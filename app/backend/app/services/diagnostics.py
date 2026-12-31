from __future__ import annotations

import platform
import shutil
from datetime import datetime, timezone

import psutil

from app.core.config import APP_DATA_DIR
from app.database.models import ModelEntry
from app.schemas.api import (
    ReadinessCheckOut,
    SystemDiagnosticsOut,
    TrainingProfileOut,
)


def run_system_diagnostics() -> SystemDiagnosticsOut:
    mem = psutil.virtual_memory()
    ram_total_gb = round(mem.total / (1024**3), 2)
    ram_available_gb = round(mem.available / (1024**3), 2)

    disk = shutil.disk_usage(str(APP_DATA_DIR))
    disk_total_gb = round(disk.total / (1024**3), 2)
    disk_free_gb = round(disk.free / (1024**3), 2)

    gpu_detected = False
    gpu_name: str | None = None
    gpu_vram_total_gb: float | None = None
    gpu_vram_available_gb: float | None = None
    cuda_available = False
    cuda_version: str | None = None
    pytorch_version: str | None = None
    peft_available = False
    transformers_available = False

    try:
        import torch  # type: ignore

        pytorch_version = torch.__version__
        cuda_available = bool(torch.cuda.is_available())
        if cuda_available:
            cuda_version = torch.version.cuda
            gpu_detected = True
            gpu_name = torch.cuda.get_device_name(0)
            try:
                free_b, total_b = torch.cuda.mem_get_info(0)
                gpu_vram_total_gb = round(total_b / (1024**3), 2)
                gpu_vram_available_gb = round(free_b / (1024**3), 2)
            except Exception:
                props = torch.cuda.get_device_properties(0)
                gpu_vram_total_gb = round(props.total_memory / (1024**3), 2)
                gpu_vram_available_gb = gpu_vram_total_gb
    except ImportError:
        pass

    try:
        import transformers  # noqa: F401
        transformers_available = True
    except ImportError:
        pass

    try:
        import peft  # noqa: F401
        peft_available = True
    except ImportError:
        pass

    issues: list[str] = []
    recommendations: list[str] = []

    if not pytorch_version:
        issues.append("PyTorch is not installed in the local Python environment.")
        recommendations.append("Install PyTorch for CPU or CUDA to enable local model fine-tuning.")
    if not transformers_available:
        issues.append("Hugging Face Transformers is not installed.")
    if not peft_available:
        recommendations.append("Install 'peft' for LoRA/QLoRA adapter training; otherwise Tuner.ai will use constrained PyTorch layer adaptation.")
    if not cuda_available:
        issues.append("No active CUDA GPU detected. Training will be limited to CPU mode (slower, small models only).")
        recommendations.append("Select a 1B-class model (e.g. Llama 3.2 1B or Qwen 2.5 1.5B) with conservative sequence length.")
    if disk_free_gb < 15.0:
        issues.append(f"Low free disk space ({disk_free_gb} GB available). At least 15 GB is recommended.")
        recommendations.append("Free up disk space or change the storage location in Settings.")
    if ram_available_gb < 4.0:
        issues.append(f"Low available system memory ({ram_available_gb} GB free).")
        recommendations.append("Close memory-heavy applications before starting training.")

    overall_status = "ready"
    if not pytorch_version or disk_free_gb < 5.0 or ram_available_gb < 2.0:
        overall_status = "needs_attention"
    elif not cuda_available or not peft_available or disk_free_gb < 15.0:
        overall_status = "needs_attention" if not cuda_available and ram_available_gb < 8.0 else "ready"

    return SystemDiagnosticsOut(
        checked_at=datetime.now(timezone.utc),
        overall_status=overall_status,
        os_name=platform.system(),
        os_version=platform.release(),
        architecture=platform.machine(),
        cpu_model=platform.processor() or "Unknown CPU",
        cpu_cores_logical=psutil.cpu_count(logical=True) or 1,
        cpu_cores_physical=psutil.cpu_count(logical=False) or 1,
        ram_total_gb=ram_total_gb,
        ram_available_gb=ram_available_gb,
        gpu_detected=gpu_detected,
        gpu_name=gpu_name,
        gpu_vram_total_gb=gpu_vram_total_gb,
        gpu_vram_available_gb=gpu_vram_available_gb,
        cuda_available=cuda_available,
        cuda_version=cuda_version,
        pytorch_version=pytorch_version,
        peft_available=peft_available,
        transformers_available=transformers_available,
        disk_total_gb=disk_total_gb,
        disk_free_gb=disk_free_gb,
        issues=issues,
        recommendations=recommendations,
    )


def evaluate_model_compatibility(model: ModelEntry, diag: SystemDiagnosticsOut) -> tuple[str, str]:
    size_gb = model.download_size_bytes / (1024**3)
    if diag.cuda_available and diag.gpu_vram_available_gb is not None:
        vram = diag.gpu_vram_available_gb
        if vram >= model.min_vram_gb:
            return "compatible", f"Fits comfortably on {diag.gpu_name} ({vram:.1f} GB free VRAM)."
        if vram >= max(2.0, model.min_vram_gb * 0.65):
            return "compatible_with_limits", f"Tight VRAM ({vram:.1f} GB free). Will use 4-bit QLoRA & gradient checkpointing."
        if diag.ram_available_gb >= model.min_ram_gb:
            return "inference_only", f"Needs ~{model.min_vram_gb} GB VRAM for training; {vram:.1f} GB free."
        return "unsupported", f"Requires {model.min_vram_gb} GB VRAM or {model.min_ram_gb} GB RAM."
    else:
        # CPU-only path
        if size_gb <= 3.5 and diag.ram_available_gb >= model.min_ram_gb:
            return "compatible_with_limits", f"CPU-only mode available ({diag.ram_available_gb:.1f} GB RAM free). Expect slower training."
        if diag.ram_available_gb >= model.min_ram_gb:
            return "inference_only", "Too large for practical CPU fine-tuning; inference-only recommended."
        return "unsupported", f"Requires {model.min_ram_gb} GB available RAM (currently {diag.ram_available_gb:.1f} GB free)."


def build_readiness_check(model: ModelEntry, dataset_records: int) -> ReadinessCheckOut:
    diag = run_system_diagnostics()
    compat, note = evaluate_model_compatibility(model, diag)

    blocking_issues: list[str] = []
    warnings: list[str] = []

    needed_disk_gb = round((model.download_size_bytes / (1024**3)) * 1.8 + 2.0, 1)
    if diag.disk_free_gb < needed_disk_gb:
        blocking_issues.append(
            f"Not enough free disk space: {needed_disk_gb} GB required, {diag.disk_free_gb} GB available."
        )

    if not diag.pytorch_version:
        blocking_issues.append("PyTorch is required for local training but was not found.")

    if dataset_records == 0:
        blocking_issues.append("No approved dataset records found. Prepare and approve your dataset first.")

    if not diag.peft_available:
        warnings.append("PEFT library is not installed; LoRA adapter training requires 'peft' or will fall back to lightweight PyTorch tuning.")

    if diag.cuda_available and diag.gpu_vram_available_gb is not None:
        vram = diag.gpu_vram_available_gb
        if compat == "compatible":
            status = "ready"
            headline = "Your computer is ready to train this model"
            explanation = f"{diag.gpu_name} has {vram:.1f} GB free VRAM, which meets the recommended requirement for {model.display_name}."
            perf_class = "Fast"
            batch_size = 2
            seq_len = 1024
            quant = "4-bit QLoRA" if model.min_vram_gb >= 6 else "fp16 LoRA"
            time_range = "5 - 20 minutes (approximate)"
        elif compat == "compatible_with_limits":
            status = "ready_with_limits"
            headline = "Ready with memory-saving limits"
            explanation = f"Available VRAM ({vram:.1f} GB) is tight for {model.display_name}. Tuner.ai will reduce batch size and enable gradient checkpointing."
            warnings.append(note)
            perf_class = "Moderate"
            batch_size = 1
            seq_len = 512
            quant = "4-bit QLoRA"
            time_range = "15 - 45 minutes (approximate)"
        elif compat == "inference_only":
            status = "inference_only"
            headline = "Inference only on this machine"
            explanation = f"{model.display_name} exceeds available training memory ({vram:.1f} GB VRAM). Select a smaller model or run inference only."
            blocking_issues.append(note)
            perf_class = "Not practical"
            batch_size = 1
            seq_len = 512
            quant = "4-bit QLoRA"
            time_range = "Not recommended"
        else:
            status = "not_ready"
            headline = "Not ready for this model"
            explanation = note
            blocking_issues.append(note)
            perf_class = "Not practical"
            batch_size = 1
            seq_len = 512
            quant = "4-bit QLoRA"
            time_range = "Unavailable"
    else:
        # CPU-only evaluation
        if compat == "compatible_with_limits":
            status = "ready_with_limits"
            headline = "Ready in CPU-only mode (slower)"
            explanation = "No CUDA GPU was detected. Tuner.ai can run a conservative CPU profile for this compact model."
            warnings.append("CPU fine-tuning is significantly slower than GPU training and may warm up your system.")
            perf_class = "Slow"
            batch_size = 1
            seq_len = 512
            quant = "fp32 LoRA (CPU)"
            time_range = "30 - 90+ minutes (approximate)"
        elif compat == "inference_only":
            status = "inference_only"
            headline = "Too large for CPU training"
            explanation = f"{model.display_name} is not practical to fine-tune without a CUDA GPU. Choose a 1B-class model instead."
            blocking_issues.append(note)
            perf_class = "Not practical"
            batch_size = 1
            seq_len = 512
            quant = "CPU"
            time_range = "Not recommended"
        else:
            status = "not_ready"
            headline = "Insufficient memory for this model"
            explanation = note
            blocking_issues.append(note)
            perf_class = "Not practical"
            batch_size = 1
            seq_len = 512
            quant = "CPU"
            time_range = "Unavailable"

    if blocking_issues and status in ("ready", "ready_with_limits"):
        status = "not_ready"
        headline = "Action required before training"

    adaptive_epochs = 5 if dataset_records <= 100 else (4 if dataset_records <= 400 else 3)

    profile = TrainingProfileOut(
        recommended_model_id=model.id,
        recommended_model_name=model.display_name,
        training_method=model.training_support,
        quantization=quant,
        batch_size=batch_size,
        gradient_accumulation_steps=4 if batch_size == 1 else 2,
        max_seq_length=seq_len,
        learning_rate=2e-4,
        epochs=adaptive_epochs,
        gradient_checkpointing=True,
        expected_memory_range_gb=f"{max(2, model.min_vram_gb - 1)}–{model.min_ram_gb} GB",
        estimated_disk_gb=needed_disk_gb,
        performance_class=perf_class,  # type: ignore
        cpu_fallback_available=not diag.cuda_available and compat == "compatible_with_limits",
        estimated_time_range=time_range,
    )

    return ReadinessCheckOut(
        status=status,  # type: ignore
        headline=headline,
        explanation=explanation,
        blocking_issues=blocking_issues,
        warnings=warnings,
        recommended_profile=profile,
        diagnostics=diag,
    )
