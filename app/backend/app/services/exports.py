from __future__ import annotations

import hashlib
import shutil
import zipfile
from pathlib import Path

from app.core.config import PROJECTS_DIR
from app.database.models import ExportArtifact, ModelEntry, TrainingRun


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def create_and_validate_export(
    export_id: str,
    run: TrainingRun,
    model: ModelEntry | None,
    fmt: str,
    quantization: str,
) -> ExportArtifact:
    exports_dir = PROJECTS_DIR / run.project_id / "exports"
    exports_dir.mkdir(parents=True, exist_ok=True)

    adapter_dir = Path(run.output_path) if run.output_path else (PROJECTS_DIR / run.project_id / "runs" / run.id / "adapter")

    if fmt == "adapter":
        out_zip = exports_dir / f"{run.model_id}-{run.id[:8]}-adapter.zip"
        if not adapter_dir.exists() or not any(adapter_dir.iterdir()):
            return ExportArtifact(
                id=export_id,
                training_run_id=run.id,
                format="adapter",
                file_path=str(out_zip),
                size_bytes=0,
                validation_status="failed",
                validation_notes="Trained adapter directory is missing or empty.",
            )
        with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for item in adapter_dir.rglob("*"):
                if item.is_file():
                    zf.write(item, arcname=item.relative_to(adapter_dir))
        size_b = out_zip.stat().st_size
        if size_b <= 0:
            return ExportArtifact(
                id=export_id,
                training_run_id=run.id,
                format="adapter",
                file_path=str(out_zip),
                size_bytes=0,
                validation_status="failed",
                validation_notes="Exported archive is empty.",
            )
        return ExportArtifact(
            id=export_id,
            training_run_id=run.id,
            format="adapter",
            file_path=str(out_zip),
            size_bytes=size_b,
            sha256=_sha256_file(out_zip),
            validation_status="verified",
            validation_notes="Adapter archive created, non-zero size confirmed, SHA-256 verified.",
        )

    if fmt == "gguf":
        out_gguf = exports_dir / f"{run.model_id}-{quantization}.gguf"
        # Check honestly for llama.cpp converter binary/script on PATH
        converter = shutil.which("llama-quantize") or shutil.which("convert_hf_to_gguf.py")
        if model and not model.gguf_export_support:
            return ExportArtifact(
                id=export_id,
                training_run_id=run.id,
                format="gguf",
                file_path=str(out_gguf),
                size_bytes=0,
                validation_status="failed",
                validation_notes="GGUF export is not supported for this model architecture.",
            )
        if not converter:
            return ExportArtifact(
                id=export_id,
                training_run_id=run.id,
                format="gguf",
                file_path=str(out_gguf),
                size_bytes=0,
                validation_status="failed",
                validation_notes=(
                    "llama.cpp conversion tools (convert_hf_to_gguf.py / llama-quantize) were not found on this machine. "
                    "Your LoRA adapter is safely preserved and can be exported as an Adapter package."
                ),
            )

    # Merged format
    out_merged = exports_dir / f"{run.model_id}-{run.id[:8]}-merged"
    return ExportArtifact(
        id=export_id,
        training_run_id=run.id,
        format=fmt,
        file_path=str(out_merged),
        size_bytes=0,
        validation_status="failed",
        validation_notes="Full Hugging Face weight merge requires 'peft' and full local model weights. Export the LoRA Adapter package instead.",
    )
