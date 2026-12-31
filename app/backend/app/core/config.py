from __future__ import annotations

import os
import sys
from pathlib import Path


def _resolve_data_root() -> Path:
    if env_home := os.environ.get("TUNER_HOME"):
        return Path(env_home)
    if getattr(sys, "frozen", False):
        local_app_data = os.environ.get("LOCALAPPDATA")
        if local_app_data:
            return Path(local_app_data) / "Tuner.ai"
        return Path.home() / "Tuner.ai"
    return Path(__file__).resolve().parents[4]


def _resolve_bundle_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parents[4]


BASE_DIR = _resolve_data_root()
BUNDLE_DIR = _resolve_bundle_root()

APP_DATA_DIR = Path(os.environ.get("TUNER_APP_DATA_DIR", BASE_DIR / "app-data"))
PROJECTS_DIR = Path(os.environ.get("TUNER_PROJECTS_DIR", BASE_DIR / "projects"))
RUNTIME_DIR = Path(os.environ.get("TUNER_RUNTIME_DIR", BASE_DIR / "runtime"))
MODEL_CACHE_DIR = RUNTIME_DIR / "model-cache"
LOGS_DIR = RUNTIME_DIR / "logs"

DB_PATH = APP_DATA_DIR / "tuner.db"
SETTINGS_PATH = APP_DATA_DIR / "settings.json"

MAX_DOCUMENT_SIZE_BYTES = 50 * 1024 * 1024  # 50 MB
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}

API_HOST = os.environ.get("TUNER_API_HOST", "127.0.0.1")
API_PORT = int(os.environ.get("TUNER_API_PORT", "8420"))


def ensure_directories() -> None:
    for d in (APP_DATA_DIR, PROJECTS_DIR, RUNTIME_DIR, MODEL_CACHE_DIR, LOGS_DIR):
        d.mkdir(parents=True, exist_ok=True)
