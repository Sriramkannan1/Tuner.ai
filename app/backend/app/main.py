from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from sqlalchemy import text
from app.api.v1.router import router as v1_router
from app.core.config import API_HOST, API_PORT, BUNDLE_DIR, ensure_directories
from app.database.db import Base, SessionLocal, engine
from app.services.models_catalog import seed_models_if_empty
from app.services.training import recover_stale_runs

FRONTEND_DIST = BUNDLE_DIR / "app" / "frontend" / "dist"
if not FRONTEND_DIST.exists():
    FRONTEND_DIST = BUNDLE_DIR / "frontend_dist"


def _ensure_schema_migrations() -> None:
    with engine.begin() as conn:
        m_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(models)")).fetchall()]
        if "download_error" not in m_cols:
            conn.execute(text("ALTER TABLE models ADD COLUMN download_error TEXT"))

        dv_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(dataset_versions)")).fetchall()]
        if "estimated_tokens" not in dv_cols:
            conn.execute(text("ALTER TABLE dataset_versions ADD COLUMN estimated_tokens INTEGER DEFAULT 0"))
        if "quality_scorecard_json" not in dv_cols:
            conn.execute(text("ALTER TABLE dataset_versions ADD COLUMN quality_scorecard_json TEXT DEFAULT '{}'"))

        dr_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(dataset_records)")).fetchall()]
        if "task_family" not in dr_cols:
            conn.execute(text("ALTER TABLE dataset_records ADD COLUMN task_family TEXT DEFAULT 'Factual Knowledge'"))
        if "document_category" not in dr_cols:
            conn.execute(text("ALTER TABLE dataset_records ADD COLUMN document_category TEXT DEFAULT 'General Knowledge'"))
        if "quality_score" not in dr_cols:
            conn.execute(text("ALTER TABLE dataset_records ADD COLUMN quality_score INTEGER DEFAULT 90"))
        if "evidence_quote" not in dr_cols:
            conn.execute(text("ALTER TABLE dataset_records ADD COLUMN evidence_quote TEXT"))
        if "split_group" not in dr_cols:
            conn.execute(text("ALTER TABLE dataset_records ADD COLUMN split_group TEXT DEFAULT 'train'"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_directories()
    Base.metadata.create_all(bind=engine)
    _ensure_schema_migrations()
    db = SessionLocal()
    try:
        seed_models_if_empty(db)
    finally:
        db.close()
    recover_stale_runs()
    yield


app = FastAPI(
    title="Tuner.ai Local API",
    version="1.0.0",
    lifespan=lifespan,
)

# Restrict CORS to local desktop/dev origins only
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
        "http://127.0.0.1:8420",
        "http://localhost:8420",
        "tauri://localhost",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(v1_router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "tuner-ai-local-backend", "version": "1.0.4"}


# Serve built React frontend when running as a standalone Python desktop app
if FRONTEND_DIST.exists() and (FRONTEND_DIST / "index.html").exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host=API_HOST, port=API_PORT, reload=False)
