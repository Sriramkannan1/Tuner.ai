from __future__ import annotations

import ctypes
import os
import subprocess
import sys
import threading
import time
import warnings
from pathlib import Path

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")
os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("USE_TORCH", "1")
os.environ.setdefault("TRANSFORMERS_NO_ADVISORY_WARNINGS", "1")
warnings.filterwarnings("ignore", category=FutureWarning)

import httpx
import psutil

BACKEND_PORT = 8420
BACKEND_VERSION = "1.0.4"
BASE_URL = f"http://127.0.0.1:{BACKEND_PORT}"


def _log(msg: str) -> None:
    try:
        local_app = os.environ.get("LOCALAPPDATA")
        base = Path(local_app) / "Tuner.ai" if local_app else Path.home() / "Tuner.ai"
        log_file = base / "runtime" / "logs" / "launcher.log"
        log_file.parent.mkdir(parents=True, exist_ok=True)
        ts = time.strftime("%Y-%m-%d %H:%M:%S")
        with log_file.open("a", encoding="utf-8") as f:
            f.write(f"[{ts}] {msg}\n")
    except Exception:
        pass


def _show_error(msg: str) -> None:
    _log(f"ERROR: {msg}")
    if sys.platform == "win32":
        try:
            ctypes.windll.user32.MessageBoxW(0, msg, "Tuner.ai Startup Error", 0x10)
        except Exception:
            pass


def is_backend_healthy(require_current_version: bool = False) -> bool:
    try:
        r = httpx.get(f"{BASE_URL}/health", timeout=0.6)
        if r.status_code != 200:
            return False
        if require_current_version:
            return r.json().get("version") == BACKEND_VERSION
        return True
    except Exception:
        return False


def _stop_stale_backend() -> None:
    """Terminate any process (python.exe or old Tuner.ai.exe) listening on BACKEND_PORT."""
    my_pid = os.getpid()
    _log(f"Stopping stale backend processes on port {BACKEND_PORT} (my_pid={my_pid})")
    target_pids: set[int] = set()

    try:
        for conn in psutil.net_connections(kind="inet"):
            if conn.laddr and conn.laddr.port == BACKEND_PORT and conn.pid and conn.pid != my_pid:
                target_pids.add(conn.pid)
    except Exception:
        pass

    for proc in psutil.process_iter(["pid", "name"]):
        try:
            if proc.info["pid"] == my_pid:
                continue
            name = (proc.info["name"] or "").lower()
            if "tuner.ai" in name and "setup" not in name:
                target_pids.add(proc.info["pid"])
        except Exception:
            pass

    for pid in target_pids:
        try:
            psutil.Process(pid).terminate()
        except Exception:
            pass

    deadline = time.monotonic() + 4.0
    while time.monotonic() < deadline:
        if not is_backend_healthy(require_current_version=False):
            return
        time.sleep(0.15)

    for pid in target_pids:
        try:
            psutil.Process(pid).kill()
        except Exception:
            pass
    time.sleep(0.3)


def wait_for_server(timeout: float = 25.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if is_backend_healthy(require_current_version=False):
            return True
        time.sleep(0.12)
    return False


def spawn_detached_backend() -> None:
    if getattr(sys, "frozen", False):
        cmd = [sys.executable, "--backend"]
    else:
        cmd = [sys.executable, str(Path(__file__).resolve()), "--backend"]

    creation_flags = 0
    if sys.platform == "win32":
        creation_flags = (
            subprocess.DETACHED_PROCESS
            | subprocess.CREATE_NEW_PROCESS_GROUP
            | subprocess.CREATE_NO_WINDOW
        )

    _log(f"Spawning backend: {cmd}")
    subprocess.Popen(
        cmd,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        stdin=subprocess.DEVNULL,
        creationflags=creation_flags,
        close_fds=True,
    )


def run_backend_service() -> None:
    # In --windowed PyInstaller mode sys.stdout/stderr are None; redirect safely so uvicorn never fails
    local_app = os.environ.get("LOCALAPPDATA")
    base = Path(local_app) / "Tuner.ai" if local_app else Path.home() / "Tuner.ai"
    backend_log = base / "runtime" / "logs" / "backend.log"
    backend_log.parent.mkdir(parents=True, exist_ok=True)
    if sys.stdout is None:
        sys.stdout = backend_log.open("a", encoding="utf-8")
    if sys.stderr is None:
        sys.stderr = sys.stdout

    import uvicorn

    if not getattr(sys, "frozen", False):
        backend_dir = Path(__file__).resolve().parents[1] / "backend"
        if str(backend_dir) not in sys.path:
            sys.path.insert(0, str(backend_dir))

    from app.main import app

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=BACKEND_PORT,
        log_level="warning",
        log_config=None,
    )


_SPLASH_HTML = """<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  body {
    margin: 0; height: 100vh; display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    background: radial-gradient(ellipse 68% 60% at 88% 22%, rgba(96,165,250,0.42), transparent 68%),
                linear-gradient(155deg, #f9fbff 0%, #eff5ff 50%, #e4eefe 100%);
    color: #0f172a;
  }
  .card {
    background: rgba(255,255,255,0.82); backdrop-filter: blur(20px);
    border: 1px solid rgba(255,255,255,0.95); border-radius: 28px;
    padding: 36px 48px; text-align: center;
    box-shadow: 0 18px 40px -12px rgba(15,23,42,0.09);
  }
  .badge {
    width: 54px; height: 54px; margin: 0 auto 14px; border-radius: 16px;
    background: linear-gradient(135deg, #0b57d0, #1e3a8a); color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-weight: 700; font-size: 26px;
  }
  .title { font-size: 18px; font-weight: 700; margin-bottom: 6px; }
  .sub { font-size: 13px; color: #475569; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">T</div>
    <div class="title">Tuner.ai</div>
    <div class="sub">Starting local engine...</div>
  </div>
</body>
</html>"""


def run_desktop_ui() -> None:
    import webview

    _log("Starting Tuner.ai desktop UI")
    already_ready = is_backend_healthy(require_current_version=True)

    window_holder: list[webview.Window] = []

    class DesktopApi:
        def save_file_from_url(self, path_or_url: str, default_filename: str) -> dict:
            win = window_holder[0] if window_holder else None
            if not win:
                return {"saved": False, "error": "Window not ready"}
            result = win.create_file_dialog(
                webview.SAVE_DIALOG,
                save_filename=default_filename,
            )
            if not result:
                return {"saved": False, "cancelled": True}
            target_path = result if isinstance(result, str) else result[0]
            full_url = path_or_url if path_or_url.startswith("http") else f"{BASE_URL}{path_or_url}"
            resp = httpx.get(full_url, timeout=60.0)
            resp.raise_for_status()
            Path(target_path).write_bytes(resp.content)
            return {"saved": True, "path": target_path}

    win = webview.create_window(
        title="Tuner.ai",
        url=BASE_URL if already_ready else None,
        html=None if already_ready else _SPLASH_HTML,
        width=1360,
        height=840,
        min_size=(1024, 680),
        background_color="#eef4ff",
        js_api=DesktopApi(),
    )
    window_holder.append(win)

    if not already_ready:
        def _boot_and_navigate() -> None:
            if is_backend_healthy(require_current_version=False):
                _stop_stale_backend()
            spawn_detached_backend()
            if wait_for_server():
                win.load_url(BASE_URL)
            else:
                _show_error("Failed to start the Tuner.ai local backend on port 8420.")

        threading.Thread(target=_boot_and_navigate, daemon=True).start()

    webview.start()


def main() -> None:
    try:
        if "--backend" in sys.argv:
            run_backend_service()
        else:
            run_desktop_ui()
    except Exception as exc:
        _show_error(f"Unexpected startup error: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
