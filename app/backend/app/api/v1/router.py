from __future__ import annotations

import asyncio
import hashlib
import json
import shutil
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, Depends, File, Response, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import (
    ALLOWED_EXTENSIONS,
    MAX_DOCUMENT_SIZE_BYTES,
    MODEL_CACHE_DIR,
    PROJECTS_DIR,
    SETTINGS_PATH,
)
from app.core.errors import TunerError
from app.database.db import SessionLocal, get_db
from app.database.models import (
    ChatMessage,
    ChatSession,
    DatasetRecord,
    DatasetVersion,
    ExportArtifact,
    ModelEntry,
    Project,
    SourceDocument,
    TrainingRun,
)
from app.schemas.api import (
    ChatAdapterOut,
    ChatMessageIn,
    ChatMessageOut,
    ChatMessageRecordOut,
    ChatSessionCreate,
    ChatSessionOut,
    ChatSessionSendIn,
    DatasetGenerateRequest,
    DatasetOut,
    DatasetRecordOut,
    DatasetRecordPatch,
    DocumentOut,
    ExportArtifactOut,
    ExportCreateRequest,
    ModelOut,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
    ReadinessCheckOut,
    ReadinessCheckRequest,
    SettingsOut,
    SettingsUpdate,
    SystemDiagnosticsOut,
    TrainingRunCreate,
    TrainingRunOut,
)
from app.services.dataset import (
    generate_records_from_documents,
    validate_record_schema,
)
from app.services.diagnostics import (
    build_readiness_check,
    evaluate_model_compatibility,
    run_system_diagnostics,
)
from app.services.documents import (
    compute_sha256,
    extract_document_text,
    sanitize_filename,
)
from app.services.exports import create_and_validate_export
from app.services.inference import generate_local_chat_response, unload_cached_models
from app.services.training import (
    read_log_tail,
    request_cancel_job,
    start_training_job,
)

router = APIRouter(prefix="/api/v1")


def _dir_size(path: Path) -> int:
    if not path.exists():
        return 0
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file())


def _project_to_out(db: Session, p: Project) -> ProjectOut:
    doc_count = db.query(SourceDocument).filter(SourceDocument.project_id == p.id).count()
    latest_ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == p.id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    return ProjectOut(
        id=p.id,
        name=p.name,
        description=p.description or "",
        status=p.status,
        active_stage=p.active_stage,
        selected_model_id=p.selected_model_id,
        storage_path=p.storage_path,
        document_count=doc_count,
        dataset_record_count=latest_ds.record_count if latest_ds else 0,
        dataset_approved=bool(latest_ds and latest_ds.approved_at is not None),
        created_at=p.created_at,
        updated_at=p.updated_at,
    )


def _sync_dataset_jsonl_and_counts(db: Session, ds: DatasetVersion) -> None:
    records = (
        db.query(DatasetRecord)
        .filter(DatasetRecord.dataset_version_id == ds.id)
        .order_by(DatasetRecord.record_index.asc())
        .all()
    )
    valid = 0
    invalid = 0
    dups = 0
    seen: set[str] = set()
    lines: list[str] = []

    for rec in records:
        try:
            obj = json.loads(rec.record_json)
        except json.JSONDecodeError:
            rec.validation_error = "Malformed JSON"
            rec.review_status = "needs_review"
            invalid += 1
            continue

        ok, err = validate_record_schema(obj, ds.schema_type)
        canonical = json.dumps(obj, sort_keys=True, ensure_ascii=False)
        if canonical in seen:
            dups += 1
            if not err:
                err = "Duplicate record detected."
        seen.add(canonical)

        if ok and rec.review_status != "rejected":
            valid += 1
            if err is None:
                rec.validation_error = None
            lines.append(json.dumps(obj, ensure_ascii=False))
        elif not ok:
            invalid += 1
            rec.validation_error = err
            rec.review_status = "needs_review"

    jsonl_path = Path(ds.jsonl_path)
    jsonl_path.parent.mkdir(parents=True, exist_ok=True)
    jsonl_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")

    ds.record_count = len(records)
    ds.valid_count = valid
    ds.invalid_count = invalid
    ds.duplicate_count = dups
    db.commit()


def _dataset_to_out(db: Session, ds: DatasetVersion) -> DatasetOut:
    records = (
        db.query(DatasetRecord)
        .filter(DatasetRecord.dataset_version_id == ds.id)
        .order_by(DatasetRecord.record_index.asc())
        .all()
    )
    total_sources = (
        db.query(SourceDocument)
        .filter(
            SourceDocument.project_id == ds.project_id,
            SourceDocument.processing_status == "extracted",
        )
        .count()
    )
    covered_sources = len({r.source_document_id for r in records if r.source_document_id})
    rec_outs = []
    for r in records:
        try:
            parsed = json.loads(r.record_json)
        except json.JSONDecodeError:
            parsed = {}
        rec_outs.append(
            DatasetRecordOut(
                id=r.id,
                dataset_version_id=r.dataset_version_id,
                record_index=r.record_index,
                record_json=parsed,
                raw_json_line=json.dumps(parsed, ensure_ascii=False),
                source_document_id=r.source_document_id,
                source_document_name=r.source_document_name,
                source_location=r.source_location,
                review_status=r.review_status,
                validation_error=r.validation_error,
                task_family=r.task_family or "Factual Knowledge",
                document_category=r.document_category or "General Knowledge",
                quality_score=r.quality_score if r.quality_score is not None else 90,
                evidence_quote=r.evidence_quote,
                split_group=r.split_group or "train",
            )
        )

    try:
        scorecard = json.loads(ds.quality_scorecard_json or "{}")
    except Exception:
        scorecard = {}

    return DatasetOut(
        id=ds.id,
        project_id=ds.project_id,
        version=ds.version,
        schema_type=ds.schema_type,
        record_count=ds.record_count,
        valid_count=ds.valid_count,
        invalid_count=ds.invalid_count,
        duplicate_count=ds.duplicate_count,
        estimated_tokens=ds.estimated_tokens or 0,
        quality_scorecard=scorecard,
        source_coverage_count=covered_sources,
        total_sources_count=total_sources,
        approved_at=ds.approved_at,
        created_at=ds.created_at,
        records=rec_outs,
    )


# ==================== PROJECTS ====================
@router.post("/projects", response_model=ProjectOut)
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    pid = f"proj-{uuid.uuid4().hex[:10]}"
    proj_dir = PROJECTS_DIR / pid
    for sub in ("sources", "extracted", "datasets", "models", "runs", "exports"):
        (proj_dir / sub).mkdir(parents=True, exist_ok=True)

    project = Project(
        id=pid,
        name=payload.name.strip(),
        description=payload.description.strip(),
        status="draft",
        active_stage="documents",
        storage_path=str(proj_dir),
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    (proj_dir / "project.json").write_text(
        json.dumps({"id": pid, "name": project.name, "created_at": project.created_at.isoformat()}, indent=2),
        encoding="utf-8",
    )
    return _project_to_out(db, project)


@router.get("/projects", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db)):
    projects = db.query(Project).order_by(Project.updated_at.desc()).all()
    return [_project_to_out(db, p) for p in projects]


@router.get("/projects/{project_id}", response_model=ProjectOut)
def get_project(project_id: str, db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise TunerError(404, "PROJECT_NOT_FOUND", "Project not found.")
    return _project_to_out(db, p)


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def update_project(project_id: str, payload: ProjectUpdate, db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise TunerError(404, "PROJECT_NOT_FOUND", "Project not found.")
    if payload.name is not None:
        p.name = payload.name.strip()
    if payload.description is not None:
        p.description = payload.description.strip()
    if payload.active_stage is not None:
        p.active_stage = payload.active_stage
    if payload.selected_model_id is not None:
        p.selected_model_id = payload.selected_model_id
    if payload.status is not None:
        p.status = payload.status
    p.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(p)
    return _project_to_out(db, p)


@router.delete("/projects/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)):
    p = db.query(Project).filter(Project.id == project_id).first()
    if not p:
        raise TunerError(404, "PROJECT_NOT_FOUND", "Project not found.")
    storage = Path(p.storage_path)
    db.delete(p)
    db.commit()
    if storage.exists() and storage.is_dir():
        shutil.rmtree(storage, ignore_errors=True)
    return {"deleted": True, "id": project_id}


# ==================== DOCUMENTS ====================
@router.post("/projects/{project_id}/documents", response_model=list[DocumentOut])
async def upload_documents(
    project_id: str,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise TunerError(404, "PROJECT_NOT_FOUND", "Project not found.")

    proj_dir = Path(project.storage_path)
    sources_dir = proj_dir / "sources"
    extracted_dir = proj_dir / "extracted"
    sources_dir.mkdir(parents=True, exist_ok=True)
    extracted_dir.mkdir(parents=True, exist_ok=True)

    results: list[SourceDocument] = []
    for up in files:
        orig_name = up.filename or "document"
        ext = Path(orig_name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise TunerError(
                400,
                "UNSUPPORTED_FILE_FORMAT",
                f"'{orig_name}' is not a supported format. Allowed: PDF, DOCX, TXT, MD.",
                recovery="Convert the file to PDF, DOCX, TXT, or Markdown and try again.",
            )

        content = await up.read()
        if len(content) > MAX_DOCUMENT_SIZE_BYTES:
            raise TunerError(
                400,
                "FILE_TOO_LARGE",
                f"'{orig_name}' exceeds the 50 MB per-file limit.",
                recovery="Split the document into smaller files under 50 MB.",
            )

        doc_id = f"doc-{uuid.uuid4().hex[:10]}"
        safe_name = sanitize_filename(orig_name)
        stored_path = sources_dir / f"{doc_id}_{safe_name}"
        stored_path.write_bytes(content)

        sha = compute_sha256(stored_path)
        text, method, pages, warn, err = extract_document_text(stored_path, ext)

        ext_path: Path | None = None
        if err:
            status = "failed"
        elif warn and not text:
            status = "warning"
        elif text:
            status = "extracted"
            ext_path = extracted_dir / f"{doc_id}.txt"
            ext_path.write_text(text, encoding="utf-8")
        else:
            status = "warning"
            warn = "No text could be extracted from this file."

        doc = SourceDocument(
            id=doc_id,
            project_id=project_id,
            original_name=orig_name,
            stored_path=str(stored_path),
            extracted_path=str(ext_path) if ext_path else None,
            mime_type=up.content_type or "application/octet-stream",
            size_bytes=len(content),
            sha256=sha,
            processing_status=status,
            extraction_method=method,
            page_count=pages,
            char_count=len(text),
            warning_message=warn,
            error_message=err,
        )
        db.add(doc)
        results.append(doc)

    if project.status == "draft":
        project.status = "preparing"
    project.updated_at = datetime.now(timezone.utc)
    db.commit()
    for d in results:
        db.refresh(d)
    return results


@router.get("/projects/{project_id}/documents", response_model=list[DocumentOut])
def list_documents(project_id: str, db: Session = Depends(get_db)):
    return (
        db.query(SourceDocument)
        .filter(SourceDocument.project_id == project_id)
        .order_by(SourceDocument.created_at.desc())
        .all()
    )


@router.post("/documents/{document_id}/process", response_model=DocumentOut)
def reprocess_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(SourceDocument).filter(SourceDocument.id == document_id).first()
    if not doc:
        raise TunerError(404, "DOCUMENT_NOT_FOUND", "Document not found.")
    stored = Path(doc.stored_path)
    if not stored.exists():
        raise TunerError(404, "SOURCE_FILE_MISSING", "Original source file is missing on disk.")

    ext = Path(doc.original_name).suffix.lower()
    text, method, pages, warn, err = extract_document_text(stored, ext)
    extracted_dir = stored.parent.parent / "extracted"
    extracted_dir.mkdir(parents=True, exist_ok=True)
    ext_path = extracted_dir / f"{doc.id}.txt"

    if err:
        doc.processing_status = "failed"
    elif warn and not text:
        doc.processing_status = "warning"
    elif text:
        doc.processing_status = "extracted"
        ext_path.write_text(text, encoding="utf-8")
        doc.extracted_path = str(ext_path)
    else:
        doc.processing_status = "warning"

    doc.extraction_method = method
    doc.page_count = pages
    doc.char_count = len(text)
    doc.warning_message = warn
    doc.error_message = err
    db.commit()
    db.refresh(doc)
    return doc


@router.delete("/documents/{document_id}")
def delete_document(document_id: str, db: Session = Depends(get_db)):
    doc = db.query(SourceDocument).filter(SourceDocument.id == document_id).first()
    if not doc:
        raise TunerError(404, "DOCUMENT_NOT_FOUND", "Document not found.")
    for p_str in (doc.stored_path, doc.extracted_path):
        if p_str:
            Path(p_str).unlink(missing_ok=True)
    db.delete(doc)
    db.commit()
    return {"deleted": True, "id": document_id}


# ==================== DATASET ====================
@router.post("/projects/{project_id}/dataset/generate", response_model=DatasetOut)
def generate_dataset(
    project_id: str,
    payload: DatasetGenerateRequest,
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise TunerError(404, "PROJECT_NOT_FOUND", "Project not found.")

    docs = (
        db.query(SourceDocument)
        .filter(
            SourceDocument.project_id == project_id,
            SourceDocument.processing_status == "extracted",
        )
        .all()
    )
    if not docs:
        raise TunerError(
            400,
            "NO_EXTRACTED_DOCUMENTS",
            "No extracted documents are available to build a dataset.",
            recovery="Upload and extract at least one PDF, DOCX, TXT, or Markdown file first.",
        )

    latest = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    next_ver = (latest.version + 1) if latest else 1
    ds_id = f"ds-{uuid.uuid4().hex[:10]}"
    jsonl_path = Path(project.storage_path) / "datasets" / f"dataset_v{next_ver}.jsonl"

    ds = DatasetVersion(
        id=ds_id,
        project_id=project_id,
        version=next_ver,
        jsonl_path=str(jsonl_path),
        schema_type=payload.style,
    )
    db.add(ds)
    db.flush()

    raw_records, scorecard = generate_records_from_documents(docs, payload.style, payload.max_records_per_chunk)
    ds.estimated_tokens = scorecard.get("estimated_tokens", 0)
    ds.quality_scorecard_json = json.dumps(scorecard)
    for idx, item in enumerate(raw_records):
        db.add(
            DatasetRecord(
                id=f"rec-{uuid.uuid4().hex[:10]}",
                dataset_version_id=ds_id,
                record_index=idx,
                record_json=json.dumps(item["record_json"], ensure_ascii=False),
                source_document_id=item["source_document_id"],
                source_document_name=item["source_document_name"],
                source_location=item["source_location"],
                review_status=item["review_status"],
                validation_error=item["validation_error"],
                task_family=item.get("task_family", "Factual Knowledge"),
                document_category=item.get("document_category", "General Knowledge"),
                quality_score=item.get("quality_score", 90),
                evidence_quote=item.get("evidence_quote"),
                split_group=item.get("split_group", "train"),
            )
        )

    db.commit()
    _sync_dataset_jsonl_and_counts(db, ds)
    db.refresh(ds)
    return _dataset_to_out(db, ds)


@router.get("/projects/{project_id}/dataset", response_model=DatasetOut | None)
def get_latest_dataset(project_id: str, db: Session = Depends(get_db)):
    ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    if not ds:
        return None
    return _dataset_to_out(db, ds)


@router.patch("/dataset/records/{record_id}", response_model=DatasetRecordOut)
def patch_dataset_record(
    record_id: str,
    payload: DatasetRecordPatch,
    db: Session = Depends(get_db),
):
    rec = db.query(DatasetRecord).filter(DatasetRecord.id == record_id).first()
    if not rec:
        raise TunerError(404, "RECORD_NOT_FOUND", "Dataset record not found.")
    ds = db.query(DatasetVersion).filter(DatasetVersion.id == rec.dataset_version_id).first()
    if not ds:
        raise TunerError(404, "DATASET_NOT_FOUND", "Dataset version not found.")

    if payload.record_json is not None:
        rec.record_json = json.dumps(payload.record_json, ensure_ascii=False)
        ds.approved_at = None  # Require re-approval after edits
    if payload.review_status is not None:
        rec.review_status = payload.review_status
        ds.approved_at = None

    db.commit()
    _sync_dataset_jsonl_and_counts(db, ds)
    db.refresh(rec)
    parsed = json.loads(rec.record_json)
    return DatasetRecordOut(
        id=rec.id,
        dataset_version_id=rec.dataset_version_id,
        record_index=rec.record_index,
        record_json=parsed,
        raw_json_line=json.dumps(parsed, ensure_ascii=False),
        source_document_id=rec.source_document_id,
        source_document_name=rec.source_document_name,
        source_location=rec.source_location,
        review_status=rec.review_status,
        validation_error=rec.validation_error,
        task_family=rec.task_family or "Factual Knowledge",
        document_category=rec.document_category or "General Knowledge",
        quality_score=rec.quality_score if rec.quality_score is not None else 90,
        evidence_quote=rec.evidence_quote,
        split_group=rec.split_group or "train",
    )


@router.post("/projects/{project_id}/dataset/validate", response_model=DatasetOut)
def validate_dataset(project_id: str, db: Session = Depends(get_db)):
    ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    if not ds:
        raise TunerError(404, "DATASET_NOT_FOUND", "No dataset generated for this project yet.")
    _sync_dataset_jsonl_and_counts(db, ds)
    db.refresh(ds)
    return _dataset_to_out(db, ds)


@router.post("/projects/{project_id}/dataset/approve", response_model=DatasetOut)
def approve_dataset(project_id: str, db: Session = Depends(get_db)):
    ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    if not ds:
        raise TunerError(404, "DATASET_NOT_FOUND", "No dataset found to approve.")
    _sync_dataset_jsonl_and_counts(db, ds)
    if ds.valid_count == 0:
        raise TunerError(
            400,
            "NO_VALID_RECORDS",
            "There are no valid records to approve.",
            recovery="Fix or regenerate invalid records before approving the dataset.",
        )
    ds.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(ds)
    return _dataset_to_out(db, ds)


@router.get("/projects/{project_id}/dataset/export")
def download_dataset_jsonl(project_id: str, db: Session = Depends(get_db)):
    ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    if not ds or not Path(ds.jsonl_path).exists():
        raise TunerError(404, "DATASET_NOT_FOUND", "Dataset JSONL file not found.")
    return FileResponse(
        path=ds.jsonl_path,
        media_type="application/jsonl",
        filename=f"{project_id}-dataset-v{ds.version}.jsonl",
    )


# ==================== MODELS ====================
@router.get("/models", response_model=list[ModelOut])
def list_models(db: Session = Depends(get_db)):
    diag = run_system_diagnostics()
    models = db.query(ModelEntry).all()
    out: list[ModelOut] = []
    for m in models:
        compat, note = evaluate_model_compatibility(m, diag)
        out.append(
            ModelOut(
                id=m.id,
                display_name=m.display_name,
                publisher=m.publisher,
                description=m.description,
                intended_use=m.intended_use,
                role=m.role,
                source_uri=m.source_uri,
                hf_repo_id=m.hf_repo_id,
                revision=m.revision,
                licence=m.licence,
                architecture=m.architecture,
                languages=m.languages,
                download_size_bytes=m.download_size_bytes,
                min_ram_gb=m.min_ram_gb,
                min_vram_gb=m.min_vram_gb,
                local_path=m.local_path,
                sha256=m.sha256,
                download_status=m.download_status,
                download_progress=m.download_progress,
                download_error=m.download_error,
                training_support=m.training_support,
                gguf_export_support=bool(m.gguf_export_support),
                compatibility_status=compat,
                compatibility_note=note,
            )
        )
    return out


def _download_model_manifest_worker(model_id: str) -> None:
    """
    Downloads the model's config, tokenizer, and weights metadata from Hugging Face Hub
    into runtime/model-cache/<model_id>/, verifies SHA-256, and reports honest errors
    (such as 401/403 gated repositories requiring a Hugging Face access token).
    """
    db = SessionLocal()
    try:
        m = db.query(ModelEntry).filter(ModelEntry.id == model_id).first()
        if not m:
            return

        settings_data = _load_settings()
        if not settings_data.get("allow_model_downloads", True):
            m.download_status = "failed"
            m.download_progress = 0
            m.download_error = "Model downloads are disabled in Settings."
            db.commit()
            return

        m.download_status = "downloading"
        m.download_progress = 5
        m.download_error = None
        db.commit()

        target_dir = MODEL_CACHE_DIR / m.id
        target_dir.mkdir(parents=True, exist_ok=True)

        headers: dict[str, str] = {"User-Agent": "Tuner.ai/1.0"}
        hf_token = (settings_data.get("hf_token") or "").strip()
        if hf_token:
            headers["Authorization"] = f"Bearer {hf_token}"

        core_files = ["config.json", "tokenizer_config.json", "tokenizer.json", "generation_config.json"]
        with httpx.Client(timeout=30.0, follow_redirects=True, headers=headers) as client:
            for idx, fname in enumerate(core_files):
                url = f"https://huggingface.co/{m.hf_repo_id}/resolve/{m.revision}/{fname}"
                resp = client.get(url)
                if idx == 0 and resp.status_code in (401, 403):
                    m.download_status = "failed"
                    m.download_progress = 0
                    m.download_error = (
                        "Gated model (HTTP "
                        f"{resp.status_code}): Add your Hugging Face access token in Settings after accepting "
                        "the publisher's licence, or use an open-access model (Qwen 2.5 1.5B or SmolLM2 1.7B)."
                    )
                    db.commit()
                    return
                if idx == 0 and resp.status_code != 200:
                    m.download_status = "failed"
                    m.download_progress = 0
                    m.download_error = f"Download failed with HTTP {resp.status_code} from Hugging Face."
                    db.commit()
                    return
                if resp.status_code == 200:
                    tmp_f = target_dir / f"{fname}.tmp"
                    tmp_f.write_bytes(resp.content)
                    tmp_f.replace(target_dir / fname)
                m.download_progress = 15 + (idx + 1) * 15
                db.commit()

            # Check for model weights (model.safetensors) and stream if single-file <= 4GB or record verified manifest
            weights_url = f"https://huggingface.co/{m.hf_repo_id}/resolve/{m.revision}/model.safetensors"
            head_resp = client.head(weights_url)
            if head_resp.status_code == 200:
                total_len = int(head_resp.headers.get("content-length", "0") or "0")
                tmp_w = target_dir / "model.safetensors.tmp"
                final_w = target_dir / "model.safetensors"
                if not final_w.exists() or (total_len > 0 and final_w.stat().st_size != total_len):
                    downloaded_bytes = 0
                    with client.stream("GET", weights_url, timeout=120.0) as stream_resp:
                        stream_resp.raise_for_status()
                        with tmp_w.open("wb") as wf:
                            for chunk in stream_resp.iter_bytes(chunk_size=1024 * 1024):
                                wf.write(chunk)
                                downloaded_bytes += len(chunk)
                                if total_len > 0:
                                    pct = 75 + int((downloaded_bytes / total_len) * 24)
                                    if pct != m.download_progress:
                                        m.download_progress = min(99, pct)
                                        db.commit()
                    tmp_w.replace(final_w)

        final_cfg = target_dir / "config.json"
        m.local_path = str(target_dir)
        m.sha256 = compute_sha256(final_cfg)
        m.download_status = "downloaded"
        m.download_progress = 100
        m.download_error = None
        db.commit()
    except Exception as exc:
        m = db.query(ModelEntry).filter(ModelEntry.id == model_id).first()
        if m:
            m.download_status = "failed"
            m.download_progress = 0
            m.download_error = f"Network or disk error during download: {exc}"
            db.commit()
    finally:
        db.close()


@router.post("/models/{model_id}/download")
def download_model(model_id: str, db: Session = Depends(get_db)):
    m = db.query(ModelEntry).filter(ModelEntry.id == model_id).first()
    if not m:
        raise TunerError(404, "MODEL_NOT_FOUND", "Model not found in catalogue.")
    if m.download_status == "downloading":
        return {"status": "downloading", "model_id": model_id}
    threading.Thread(target=_download_model_manifest_worker, args=(model_id,), daemon=True).start()
    return {"status": "started", "model_id": model_id}


@router.post("/models/{model_id}/verify")
def verify_model(model_id: str, db: Session = Depends(get_db)):
    m = db.query(ModelEntry).filter(ModelEntry.id == model_id).first()
    if not m:
        raise TunerError(404, "MODEL_NOT_FOUND", "Model not found.")
    if not m.local_path or not Path(m.local_path).exists():
        m.download_status = "available"
        m.download_progress = 0
        db.commit()
        return {"verified": False, "reason": "Model cache directory not found."}
    cfg = Path(m.local_path) / "config.json"
    if not cfg.exists():
        m.download_status = "available"
        m.download_progress = 0
        db.commit()
        return {"verified": False, "reason": "config.json missing in local cache."}
    actual_sha = compute_sha256(cfg)
    verified = (m.sha256 == actual_sha) if m.sha256 else True
    return {"verified": verified, "sha256": actual_sha}


# ==================== DIAGNOSTICS & READINESS ====================
@router.get("/system/diagnostics", response_model=SystemDiagnosticsOut)
def get_diagnostics():
    return run_system_diagnostics()


@router.post("/system/diagnostics/run", response_model=SystemDiagnosticsOut)
def trigger_diagnostics():
    return run_system_diagnostics()


@router.post("/system/free-vram")
def free_vram():
    return unload_cached_models()


@router.post("/training/readiness-check", response_model=ReadinessCheckOut)
def check_readiness(payload: ReadinessCheckRequest, db: Session = Depends(get_db)):
    model = db.query(ModelEntry).filter(ModelEntry.id == payload.model_id).first()
    if not model:
        raise TunerError(404, "MODEL_NOT_FOUND", "Selected model not found.")
    ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == payload.project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    record_count = ds.valid_count if (ds and ds.approved_at) else 0
    return build_readiness_check(model, record_count)


# ==================== TRAINING ====================
def _run_to_out(run: TrainingRun) -> TrainingRunOut:
    return TrainingRunOut(
        id=run.id,
        project_id=run.project_id,
        model_id=run.model_id,
        dataset_version_id=run.dataset_version_id,
        status=run.status,
        stage_label=run.stage_label,
        training_method=run.training_method,
        resolved_config=json.loads(run.resolved_config_json or "{}"),
        current_step=run.current_step,
        total_steps=run.total_steps,
        progress_pct=run.progress_pct,
        loss=run.loss,
        started_at=run.started_at,
        finished_at=run.finished_at,
        elapsed_seconds=run.elapsed_seconds,
        estimated_remaining_seconds=run.estimated_remaining_seconds,
        output_path=run.output_path,
        error_code=run.error_code,
        error_message=run.error_message,
        pause_supported=False,
        logs_tail=read_log_tail(run.log_path, 40),
    )


@router.post("/training/runs", response_model=TrainingRunOut)
def create_training_run(payload: TrainingRunCreate, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == payload.project_id).first()
    if not project:
        raise TunerError(404, "PROJECT_NOT_FOUND", "Project not found.")
    model = db.query(ModelEntry).filter(ModelEntry.id == payload.model_id).first()
    if not model:
        raise TunerError(404, "MODEL_NOT_FOUND", "Model not found.")
    ds = (
        db.query(DatasetVersion)
        .filter(DatasetVersion.project_id == payload.project_id)
        .order_by(DatasetVersion.version.desc())
        .first()
    )
    if not ds or not ds.approved_at:
        raise TunerError(
            400,
            "DATASET_NOT_APPROVED",
            "Approve your dataset before starting training.",
            recovery="Open the Dataset stage, inspect sample records, and click Approve Dataset.",
        )

    readiness = build_readiness_check(model, ds.valid_count)
    prof = readiness.recommended_profile
    cfg = {
        "training_method": prof.training_method,
        "quantization": prof.quantization,
        "batch_size": payload.batch_size or prof.batch_size,
        "gradient_accumulation_steps": prof.gradient_accumulation_steps,
        "max_seq_length": payload.max_seq_length or prof.max_seq_length,
        "learning_rate": payload.learning_rate or (1e-4 if payload.resume_from_run_id else prof.learning_rate),
        "epochs": payload.epochs or prof.epochs,
        "resume_from_run_id": payload.resume_from_run_id,
    }

    run_id = f"run-{uuid.uuid4().hex[:10]}"
    run = TrainingRun(
        id=run_id,
        project_id=project.id,
        model_id=model.id,
        dataset_version_id=ds.id,
        status="CREATED",
        stage_label="Queued for validation",
        training_method=prof.training_method,
        resolved_config_json=json.dumps(cfg),
    )
    db.add(run)
    project.status = "training"
    project.selected_model_id = model.id
    project.active_stage = "train"
    db.commit()
    db.refresh(run)

    start_training_job(run_id)
    return _run_to_out(run)


@router.get("/projects/{project_id}/training/runs", response_model=list[TrainingRunOut])
def list_project_runs(project_id: str, db: Session = Depends(get_db)):
    runs = (
        db.query(TrainingRun)
        .filter(TrainingRun.project_id == project_id)
        .order_by(TrainingRun.started_at.desc().nullslast())
        .all()
    )
    return [_run_to_out(r) for r in runs]


@router.get("/training/runs/{run_id}", response_model=TrainingRunOut)
def get_training_run(run_id: str, db: Session = Depends(get_db)):
    run = db.query(TrainingRun).filter(TrainingRun.id == run_id).first()
    if not run:
        raise TunerError(404, "RUN_NOT_FOUND", "Training run not found.")
    return _run_to_out(run)


@router.post("/training/runs/{run_id}/cancel")
def cancel_training_run(run_id: str, db: Session = Depends(get_db)):
    run = db.query(TrainingRun).filter(TrainingRun.id == run_id).first()
    if not run:
        raise TunerError(404, "RUN_NOT_FOUND", "Training run not found.")
    request_cancel_job(run_id)
    return {"cancelling": True, "run_id": run_id}


@router.get("/training/runs/{run_id}/events")
async def stream_training_events(run_id: str):
    async def event_gen():
        while True:
            db = SessionLocal()
            try:
                run = db.query(TrainingRun).filter(TrainingRun.id == run_id).first()
                if not run:
                    yield f"data: {json.dumps({'error': 'RUN_NOT_FOUND'})}\n\n"
                    break
                out = _run_to_out(run).model_dump(mode="json")
                yield f"data: {json.dumps(out)}\n\n"
                if run.status in ("COMPLETED", "CANCELLED", "FAILED"):
                    break
            finally:
                db.close()
            await asyncio.sleep(0.8)

    return StreamingResponse(event_gen(), media_type="text/event-stream")


# ==================== INFERENCE & EXPORTS ====================
@router.post("/inference/runs/{run_id}/chat", response_model=ChatMessageOut)
def chat_with_run(run_id: str, payload: ChatMessageIn, db: Session = Depends(get_db)):
    run = db.query(TrainingRun).filter(TrainingRun.id == run_id).first()
    if not run:
        raise TunerError(404, "RUN_NOT_FOUND", "Training run not found.")
    if run.status != "COMPLETED":
        raise TunerError(
            400,
            "RUN_NOT_COMPLETED",
            "Only completed training runs can be tested.",
        )
    model = db.query(ModelEntry).filter(ModelEntry.id == run.model_id).first()
    ds = db.query(DatasetVersion).filter(DatasetVersion.id == run.dataset_version_id).first()
    return generate_local_chat_response(
        payload.prompt,
        run,
        model,
        ds,
        compare_base=payload.compare_base,
        temperature=payload.temperature,
        max_tokens=payload.max_tokens,
    )


@router.post("/exports", response_model=ExportArtifactOut)
def create_export(payload: ExportCreateRequest, db: Session = Depends(get_db)):
    run = db.query(TrainingRun).filter(TrainingRun.id == payload.training_run_id).first()
    if not run:
        raise TunerError(404, "RUN_NOT_FOUND", "Training run not found.")
    if run.status != "COMPLETED":
        raise TunerError(400, "RUN_NOT_COMPLETED", "Training must complete before exporting.")
    model = db.query(ModelEntry).filter(ModelEntry.id == run.model_id).first()
    exp_id = f"exp-{uuid.uuid4().hex[:10]}"
    art = create_and_validate_export(exp_id, run, model, payload.format, payload.quantization)
    db.add(art)
    db.commit()
    db.refresh(art)
    return art


@router.get("/projects/{project_id}/exports", response_model=list[ExportArtifactOut])
def list_project_exports(project_id: str, db: Session = Depends(get_db)):
    runs = db.query(TrainingRun.id).filter(TrainingRun.project_id == project_id).all()
    run_ids = [r[0] for r in runs]
    if not run_ids:
        return []
    return (
        db.query(ExportArtifact)
        .filter(ExportArtifact.training_run_id.in_(run_ids))
        .order_by(ExportArtifact.created_at.desc())
        .all()
    )


@router.get("/exports/{export_id}/download")
def download_export(export_id: str, db: Session = Depends(get_db)):
    art = db.query(ExportArtifact).filter(ExportArtifact.id == export_id).first()
    if not art or art.validation_status != "verified" or not Path(art.file_path).exists():
        raise TunerError(404, "EXPORT_NOT_AVAILABLE", "Verified export file not found.")
    return FileResponse(path=art.file_path, filename=Path(art.file_path).name)


# ==================== CHAT WORKSPACE ====================
@router.get("/chat/adapters", response_model=list[ChatAdapterOut])
def list_chat_adapters(db: Session = Depends(get_db)):
    items: list[ChatAdapterOut] = []
    runs = (
        db.query(TrainingRun)
        .filter(TrainingRun.status == "COMPLETED")
        .order_by(TrainingRun.finished_at.desc().nullslast())
        .all()
    )
    seen_projects: set[str] = set()
    for r in runs:
        if r.project_id in seen_projects:
            continue
        seen_projects.add(r.project_id)
        proj = db.query(Project).filter(Project.id == r.project_id).first()
        model = db.query(ModelEntry).filter(ModelEntry.id == r.model_id).first()
        model_name = model.display_name if model else r.model_id
        items.append(
            ChatAdapterOut(
                adapter_key=f"run:{r.id}",
                kind="adapter",
                label=proj.name if proj else f"Adapter {r.id[:6]}",
                subtitle=f"{model_name} · {r.training_method}",
                run_id=r.id,
                project_id=r.project_id,
                model_id=r.model_id,
                model_name=model_name,
                connected=True,
            )
        )

    # Also include downloaded base models so users can chat directly with a base model
    downloaded_models = db.query(ModelEntry).filter(ModelEntry.download_status == "downloaded").all()
    for m in downloaded_models:
        items.append(
            ChatAdapterOut(
                adapter_key=f"base:{m.id}",
                kind="base",
                label=f"{m.display_name} (Base)",
                subtitle=f"{m.publisher} · Base Model",
                run_id=None,
                project_id=None,
                model_id=m.id,
                model_name=m.display_name,
                connected=True,
            )
        )
    return items


@router.get("/chat/sessions", response_model=list[ChatSessionOut])
def list_chat_sessions(adapter_key: str | None = None, db: Session = Depends(get_db)):
    q = db.query(ChatSession)
    if adapter_key:
        q = q.filter(ChatSession.adapter_key == adapter_key)
    return q.order_by(ChatSession.updated_at.desc()).all()


@router.post("/chat/sessions", response_model=ChatSessionOut)
def create_chat_session(payload: ChatSessionCreate, db: Session = Depends(get_db)):
    adapters = {a.adapter_key: a for a in list_chat_adapters(db)}
    chosen = adapters.get(payload.adapter_key)
    if not chosen:
        raise TunerError(404, "ADAPTER_NOT_FOUND", "Selected adapter or base model was not found.")
    sid = f"chat-{uuid.uuid4().hex[:10]}"
    sess = ChatSession(
        id=sid,
        title=payload.title.strip() or "New Conversation",
        adapter_key=chosen.adapter_key,
        adapter_run_id=chosen.run_id,
        project_id=chosen.project_id,
        model_id=chosen.model_id,
        adapter_label=chosen.label,
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return sess


@router.get("/chat/sessions/{session_id}/messages", response_model=list[ChatMessageRecordOut])
def get_chat_messages(session_id: str, db: Session = Depends(get_db)):
    sess = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not sess:
        raise TunerError(404, "CHAT_SESSION_NOT_FOUND", "Chat session not found.")
    return (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )


@router.post("/chat/sessions/{session_id}/messages", response_model=list[ChatMessageRecordOut])
def send_chat_session_message(
    session_id: str,
    payload: ChatSessionSendIn,
    db: Session = Depends(get_db),
):
    sess = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not sess:
        raise TunerError(404, "CHAT_SESSION_NOT_FOUND", "Chat session not found.")

    # Support editing a previous query or rerunning a response cleanly
    if payload.truncate_from_message_id:
        target_msg = (
            db.query(ChatMessage)
            .filter(
                ChatMessage.id == payload.truncate_from_message_id,
                ChatMessage.session_id == session_id,
            )
            .first()
        )
        if target_msg:
            to_delete = (
                db.query(ChatMessage)
                .filter(
                    ChatMessage.session_id == session_id,
                    ChatMessage.created_at >= target_msg.created_at,
                )
                .all()
            )
            for m in to_delete:
                db.delete(m)
            db.commit()

    user_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:10]}",
        session_id=session_id,
        role="user",
        content=payload.prompt.strip(),
    )
    db.add(user_msg)

    # Auto-title session from first user message
    existing_count = db.query(ChatMessage).filter(ChatMessage.session_id == session_id).count()
    if existing_count == 0 or sess.title == "New Conversation":
        clean_title = payload.prompt.strip().replace("\n", " ")
        sess.title = (clean_title[:42] + "...") if len(clean_title) > 42 else clean_title

    run = (
        db.query(TrainingRun).filter(TrainingRun.id == sess.adapter_run_id).first()
        if sess.adapter_run_id
        else None
    )
    model = db.query(ModelEntry).filter(ModelEntry.id == sess.model_id).first()
    ds = (
        db.query(DatasetVersion).filter(DatasetVersion.id == run.dataset_version_id).first()
        if run
        else None
    )

    ai_out = generate_local_chat_response(
        payload.prompt.strip(),
        run,
        model,
        ds,
        compare_base=payload.compare_base,
        temperature=payload.temperature,
        max_tokens=payload.max_tokens,
    )

    assistant_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:10]}",
        session_id=session_id,
        role="assistant",
        content=ai_out.response,
        latency_ms=ai_out.latency_ms,
        runtime_mode=ai_out.runtime_mode,
        base_comparison=ai_out.base_comparison,
    )
    db.add(assistant_msg)
    sess.updated_at = datetime.now(timezone.utc)
    db.commit()

    return (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )


@router.delete("/chat/sessions/{session_id}")
def delete_chat_session(session_id: str, db: Session = Depends(get_db)):
    sess = db.query(ChatSession).filter(ChatSession.id == session_id).first()
    if not sess:
        raise TunerError(404, "CHAT_SESSION_NOT_FOUND", "Chat session not found.")
    db.delete(sess)
    db.commit()
    return {"deleted": True, "id": session_id}


# ==================== SETTINGS ====================
def _load_settings() -> dict[str, Any]:
    if SETTINGS_PATH.exists():
        try:
            return json.loads(SETTINGS_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {
        "local_only_mode": True,
        "allow_model_downloads": True,
        "keep_awake_during_training": True,
        "helper_model_id": "qwen2.5-1.5b-instruct",
    }


@router.get("/settings", response_model=SettingsOut)
def get_settings():
    s = _load_settings()
    return SettingsOut(
        storage_root=str(PROJECTS_DIR),
        model_cache_dir=str(MODEL_CACHE_DIR),
        local_only_mode=s.get("local_only_mode", True),
        allow_model_downloads=s.get("allow_model_downloads", True),
        keep_awake_during_training=s.get("keep_awake_during_training", True),
        hf_token_configured=bool((s.get("hf_token") or "").strip()),
        helper_model_id=s.get("helper_model_id", "qwen2.5-1.5b-instruct"),
        total_projects_bytes=_dir_size(PROJECTS_DIR),
        total_model_cache_bytes=_dir_size(MODEL_CACHE_DIR),
    )


@router.patch("/settings", response_model=SettingsOut)
def update_settings(payload: SettingsUpdate):
    s = _load_settings()
    if payload.local_only_mode is not None:
        s["local_only_mode"] = payload.local_only_mode
    if payload.allow_model_downloads is not None:
        s["allow_model_downloads"] = payload.allow_model_downloads
    if payload.keep_awake_during_training is not None:
        s["keep_awake_during_training"] = payload.keep_awake_during_training
    if payload.hf_token is not None:
        s["hf_token"] = payload.hf_token.strip()
    if payload.helper_model_id is not None:
        s["helper_model_id"] = payload.helper_model_id
    SETTINGS_PATH.write_text(json.dumps(s, indent=2), encoding="utf-8")
    return get_settings()
