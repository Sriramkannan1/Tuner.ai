from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


# --- Projects ---
class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = Field(default=None, max_length=500)
    active_stage: Optional[str] = None
    selected_model_id: Optional[str] = None
    status: Optional[str] = None


class ProjectOut(BaseModel):
    id: str
    name: str
    description: str
    status: str
    active_stage: str
    selected_model_id: Optional[str]
    storage_path: str
    document_count: int = 0
    dataset_record_count: int = 0
    dataset_approved: bool = False
    created_at: datetime
    updated_at: datetime


# --- Documents ---
class DocumentOut(BaseModel):
    id: str
    project_id: str
    original_name: str
    mime_type: str
    size_bytes: int
    sha256: str
    processing_status: str
    extraction_method: Optional[str]
    page_count: int
    char_count: int
    warning_message: Optional[str]
    error_message: Optional[str]
    created_at: datetime


# --- Dataset ---
DatasetStyle = Literal["qa", "instruction", "conversation", "completion"]


class DatasetGenerateRequest(BaseModel):
    style: DatasetStyle = "instruction"
    max_records_per_chunk: int = Field(default=4, ge=1, le=8)


class DatasetRecordOut(BaseModel):
    id: str
    dataset_version_id: str
    record_index: int
    record_json: dict[str, Any]
    raw_json_line: str
    source_document_id: Optional[str]
    source_document_name: Optional[str]
    source_location: Optional[str]
    review_status: str
    validation_error: Optional[str]
    task_family: str = "Factual Knowledge"
    document_category: str = "General Knowledge"
    quality_score: int = 90
    evidence_quote: Optional[str] = None
    split_group: str = "train"


class DatasetRecordPatch(BaseModel):
    record_json: Optional[dict[str, Any]] = None
    review_status: Optional[Literal["pending", "approved", "needs_review", "rejected"]] = None


class DatasetOut(BaseModel):
    id: str
    project_id: str
    version: int
    schema_type: str
    record_count: int
    valid_count: int
    invalid_count: int
    duplicate_count: int
    estimated_tokens: int = 0
    quality_scorecard: dict[str, Any] = {}
    source_coverage_count: int
    total_sources_count: int
    approved_at: Optional[datetime]
    created_at: datetime
    records: list[DatasetRecordOut] = []


# --- Models ---
class ModelOut(BaseModel):
    id: str
    display_name: str
    publisher: str
    description: str
    intended_use: str
    role: str
    source_uri: str
    hf_repo_id: str
    revision: str
    licence: str
    architecture: str
    languages: str
    download_size_bytes: int
    min_ram_gb: int
    min_vram_gb: int
    local_path: Optional[str]
    sha256: Optional[str]
    download_status: str
    download_progress: int
    download_error: Optional[str] = None
    training_support: str
    gguf_export_support: bool
    compatibility_status: str  # compatible | compatible_with_limits | inference_only | unsupported
    compatibility_note: str


# --- Diagnostics & Readiness ---
class SystemDiagnosticsOut(BaseModel):
    checked_at: datetime
    overall_status: Literal["ready", "needs_attention", "not_checked"]
    os_name: str
    os_version: str
    architecture: str
    cpu_model: str
    cpu_cores_logical: int
    cpu_cores_physical: int
    ram_total_gb: float
    ram_available_gb: float
    gpu_detected: bool
    gpu_name: Optional[str]
    gpu_vram_total_gb: Optional[float]
    gpu_vram_available_gb: Optional[float]
    cuda_available: bool
    cuda_version: Optional[str]
    pytorch_version: Optional[str]
    peft_available: bool
    transformers_available: bool
    disk_total_gb: float
    disk_free_gb: float
    issues: list[str]
    recommendations: list[str]


class ReadinessCheckRequest(BaseModel):
    project_id: str
    model_id: str


class TrainingProfileOut(BaseModel):
    recommended_model_id: str
    recommended_model_name: str
    training_method: str
    quantization: str
    batch_size: int
    gradient_accumulation_steps: int
    max_seq_length: int
    learning_rate: float
    epochs: int
    gradient_checkpointing: bool
    expected_memory_range_gb: str
    estimated_disk_gb: float
    performance_class: Literal["Fast", "Moderate", "Slow", "Not practical"]
    cpu_fallback_available: bool
    estimated_time_range: str


class ReadinessCheckOut(BaseModel):
    status: Literal["ready", "ready_with_limits", "not_ready", "inference_only"]
    headline: str
    explanation: str
    blocking_issues: list[str]
    warnings: list[str]
    recommended_profile: TrainingProfileOut
    diagnostics: SystemDiagnosticsOut


# --- Training ---
class TrainingRunCreate(BaseModel):
    project_id: str
    model_id: str
    epochs: Optional[int] = Field(default=None, ge=1, le=20)
    batch_size: Optional[int] = Field(default=None, ge=1, le=32)
    max_seq_length: Optional[int] = Field(default=None, ge=128, le=4096)
    learning_rate: Optional[float] = Field(default=None, gt=0, lt=1)
    resume_from_run_id: Optional[str] = None


class TrainingRunOut(BaseModel):
    id: str
    project_id: str
    model_id: str
    dataset_version_id: str
    status: str
    stage_label: str
    training_method: str
    resolved_config: dict[str, Any]
    current_step: int
    total_steps: int
    progress_pct: int
    loss: Optional[str]
    started_at: Optional[datetime]
    finished_at: Optional[datetime]
    elapsed_seconds: int
    estimated_remaining_seconds: Optional[int]
    output_path: Optional[str]
    error_code: Optional[str]
    error_message: Optional[str]
    pause_supported: bool = False
    logs_tail: list[str] = []


# --- Inference & Export ---
class ChatMessageIn(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=8000)
    compare_base: bool = False
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    max_tokens: int = Field(default=256, ge=16, le=2048)


class ChatMessageOut(BaseModel):
    response: str
    latency_ms: int
    model_label: str
    runtime_mode: str
    base_comparison: Optional[str] = None
    disclaimer: str = "Local model output may contain inaccuracies. Verify important facts against your source documents."


class ExportCreateRequest(BaseModel):
    training_run_id: str
    format: Literal["adapter", "gguf", "merged"] = "gguf"
    quantization: str = "Q4_K_M"


class ExportArtifactOut(BaseModel):
    id: str
    training_run_id: str
    format: str
    file_path: str
    size_bytes: int
    sha256: Optional[str]
    validation_status: str
    validation_notes: Optional[str]
    created_at: datetime


# --- Chat Workspace ---
class ChatAdapterOut(BaseModel):
    adapter_key: str  # "run:<run_id>" or "base:<model_id>"
    kind: Literal["adapter", "base"]
    label: str
    subtitle: str
    run_id: Optional[str] = None
    project_id: Optional[str] = None
    model_id: str
    model_name: str
    connected: bool = True


class ChatSessionCreate(BaseModel):
    adapter_key: str
    title: str = "New Conversation"


class ChatSessionOut(BaseModel):
    id: str
    title: str
    adapter_key: str
    adapter_run_id: Optional[str]
    project_id: Optional[str]
    model_id: str
    adapter_label: str
    created_at: datetime
    updated_at: datetime


class ChatMessageRecordOut(BaseModel):
    id: str
    session_id: str
    role: Literal["user", "assistant"]
    content: str
    latency_ms: Optional[int] = None
    runtime_mode: Optional[str] = None
    base_comparison: Optional[str] = None
    created_at: datetime


class ChatSessionSendIn(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=8000)
    compare_base: bool = False
    temperature: float = Field(default=0.2, ge=0.0, le=2.0)
    max_tokens: int = Field(default=256, ge=16, le=2048)
    truncate_from_message_id: Optional[str] = None


# --- Settings ---
class SettingsOut(BaseModel):
    storage_root: str
    model_cache_dir: str
    local_only_mode: bool = True
    allow_model_downloads: bool = True
    keep_awake_during_training: bool = True
    hf_token_configured: bool = False
    helper_model_id: str = "qwen2.5-1.5b-instruct"
    total_projects_bytes: int = 0
    total_model_cache_bytes: int = 0


class SettingsUpdate(BaseModel):
    local_only_mode: Optional[bool] = None
    allow_model_downloads: Optional[bool] = None
    keep_awake_during_training: Optional[bool] = None
    hf_token: Optional[str] = None
    helper_model_id: Optional[str] = None
