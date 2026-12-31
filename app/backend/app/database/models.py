from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database.db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Project(Base):
    __tablename__ = "projects"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    description = Column(Text, default="")
    status = Column(String, default="draft")  # draft | preparing | ready | training | completed | failed
    active_stage = Column(String, default="documents")  # documents | dataset | models | readiness | train | test
    selected_model_id = Column(String, nullable=True)
    storage_path = Column(String, nullable=False)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    documents = relationship("SourceDocument", back_populates="project", cascade="all, delete-orphan")
    datasets = relationship("DatasetVersion", back_populates="project", cascade="all, delete-orphan")
    training_runs = relationship("TrainingRun", back_populates="project", cascade="all, delete-orphan")


class SourceDocument(Base):
    __tablename__ = "source_documents"

    id = Column(String, primary_key=True)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    original_name = Column(String, nullable=False)
    stored_path = Column(String, nullable=False)
    extracted_path = Column(String, nullable=True)
    mime_type = Column(String, nullable=False)
    size_bytes = Column(Integer, nullable=False)
    sha256 = Column(String, nullable=False)
    processing_status = Column(String, default="pending")  # pending | processing | extracted | warning | failed
    extraction_method = Column(String, nullable=True)  # pypdf | python-docx | utf8-text
    page_count = Column(Integer, default=0)
    char_count = Column(Integer, default=0)
    warning_message = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow)

    project = relationship("Project", back_populates="documents")


class DatasetVersion(Base):
    __tablename__ = "dataset_versions"

    id = Column(String, primary_key=True)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    version = Column(Integer, default=1)
    jsonl_path = Column(String, nullable=False)
    schema_type = Column(String, default="instruction")  # qa | instruction | conversation | completion
    record_count = Column(Integer, default=0)
    valid_count = Column(Integer, default=0)
    invalid_count = Column(Integer, default=0)
    duplicate_count = Column(Integer, default=0)
    estimated_tokens = Column(Integer, default=0)
    quality_scorecard_json = Column(Text, default="{}")
    approved_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow)

    project = relationship("Project", back_populates="datasets")
    records = relationship("DatasetRecord", back_populates="dataset_version", cascade="all, delete-orphan")


class DatasetRecord(Base):
    __tablename__ = "dataset_records"

    id = Column(String, primary_key=True)
    dataset_version_id = Column(String, ForeignKey("dataset_versions.id"), nullable=False)
    record_index = Column(Integer, nullable=False)
    record_json = Column(Text, nullable=False)
    source_document_id = Column(String, nullable=True)
    source_document_name = Column(String, nullable=True)
    source_location = Column(String, nullable=True)
    review_status = Column(String, default="pending")  # pending | approved | needs_review | rejected
    validation_error = Column(Text, nullable=True)
    task_family = Column(String, default="Factual Knowledge")
    document_category = Column(String, default="General Knowledge")
    quality_score = Column(Integer, default=90)
    evidence_quote = Column(Text, nullable=True)
    split_group = Column(String, default="train")

    dataset_version = relationship("DatasetVersion", back_populates="records")


class ModelEntry(Base):
    __tablename__ = "models"

    id = Column(String, primary_key=True)
    display_name = Column(String, nullable=False)
    publisher = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    intended_use = Column(String, nullable=False)
    role = Column(String, default="base")  # base | assistant
    source_uri = Column(String, nullable=False)
    hf_repo_id = Column(String, nullable=False)
    revision = Column(String, default="main")
    licence = Column(String, nullable=False)
    architecture = Column(String, nullable=False)
    languages = Column(String, default="English")
    download_size_bytes = Column(Integer, nullable=False)
    min_ram_gb = Column(Integer, default=8)
    min_vram_gb = Column(Integer, default=4)
    local_path = Column(String, nullable=True)
    sha256 = Column(String, nullable=True)
    download_status = Column(String, default="available")  # available | downloading | downloaded | failed
    download_progress = Column(Integer, default=0)
    download_error = Column(Text, nullable=True)
    training_support = Column(String, default="LoRA / QLoRA")
    gguf_export_support = Column(Integer, default=1)  # 1 = supported, 0 = unsupported
    compatibility_metadata = Column(Text, default="{}")


class TrainingRun(Base):
    __tablename__ = "training_runs"

    id = Column(String, primary_key=True)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False)
    model_id = Column(String, nullable=False)
    dataset_version_id = Column(String, nullable=False)
    status = Column(String, default="CREATED")  # CREATED | VALIDATING | PREPARING | RUNNING | SAVING | COMPLETED | CANCELLING | CANCELLED | FAILED
    stage_label = Column(String, default="Initializing")
    training_method = Column(String, default="LoRA")
    resolved_config_json = Column(Text, default="{}")
    current_step = Column(Integer, default=0)
    total_steps = Column(Integer, default=0)
    progress_pct = Column(Integer, default=0)
    loss = Column(String, nullable=True)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)
    elapsed_seconds = Column(Integer, default=0)
    estimated_remaining_seconds = Column(Integer, nullable=True)
    output_path = Column(String, nullable=True)
    log_path = Column(String, nullable=True)
    error_code = Column(String, nullable=True)
    error_message = Column(Text, nullable=True)

    project = relationship("Project", back_populates="training_runs")
    exports = relationship("ExportArtifact", back_populates="training_run", cascade="all, delete-orphan")


class ExportArtifact(Base):
    __tablename__ = "export_artifacts"

    id = Column(String, primary_key=True)
    training_run_id = Column(String, ForeignKey("training_runs.id"), nullable=False)
    format = Column(String, nullable=False)  # adapter | gguf | merged
    file_path = Column(String, nullable=False)
    size_bytes = Column(Integer, default=0)
    sha256 = Column(String, nullable=True)
    validation_status = Column(String, default="pending")  # pending | verified | failed
    validation_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow)

    training_run = relationship("TrainingRun", back_populates="exports")


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String, primary_key=True)
    title = Column(String, default="New Conversation")
    adapter_key = Column(String, nullable=False)  # e.g. "run:<run_id>" or "base:<model_id>"
    adapter_run_id = Column(String, nullable=True)
    project_id = Column(String, nullable=True)
    model_id = Column(String, nullable=False)
    adapter_label = Column(String, nullable=False)
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    messages = relationship("ChatMessage", back_populates="session", cascade="all, delete-orphan")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(String, primary_key=True)
    session_id = Column(String, ForeignKey("chat_sessions.id"), nullable=False)
    role = Column(String, nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    latency_ms = Column(Integer, nullable=True)
    runtime_mode = Column(String, nullable=True)
    base_comparison = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utcnow)

    session = relationship("ChatSession", back_populates="messages")
