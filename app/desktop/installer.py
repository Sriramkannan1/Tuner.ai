from __future__ import annotations

import io
import json
import os
import shutil
import struct
import subprocess
import sys
import threading
import time
import tkinter as tk
import zipfile
from pathlib import Path
from tkinter import messagebox, ttk

APP_NAME = "Tuner.ai"
APP_VERSION = "1.0.0"
FOOTER_MAGIC = b"TUNERZIP"
FOOTER_FMT = "<8sQQ"
FOOTER_SIZE = struct.calcsize(FOOTER_FMT)


class _AppendedSliceReader(io.RawIOBase):
    """Read-only seekable stream over an appended byte range inside an .exe."""

    def __init__(self, path: Path, offset: int, size: int) -> None:
        super().__init__()
        self._fp = path.open("rb")
        self._offset = offset
        self._size = size
        self._pos = 0
        self._fp.seek(offset)

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self._pos

    def seek(self, pos: int, whence: int = io.SEEK_SET) -> int:
        if whence == io.SEEK_SET:
            new_pos = pos
        elif whence == io.SEEK_CUR:
            new_pos = self._pos + pos
        elif whence == io.SEEK_END:
            new_pos = self._size + pos
        else:
            raise ValueError(f"Unsupported whence: {whence}")
        self._pos = max(0, min(self._size, new_pos))
        self._fp.seek(self._offset + self._pos)
        return self._pos

    def read(self, n: int = -1) -> bytes:
        remaining = self._size - self._pos
        if remaining <= 0:
            return b""
        to_read = remaining if (n is None or n < 0) else min(n, remaining)
        data = self._fp.read(to_read)
        self._pos += len(data)
        return data

    def readinto(self, b: bytearray | memoryview) -> int:
        data = self.read(len(b))
        n = len(data)
        b[:n] = data
        return n

    def close(self) -> None:
        try:
            self._fp.close()
        finally:
            super().close()


def _open_embedded_zip() -> zipfile.ZipFile:
    exe_path = Path(sys.executable)
    if getattr(sys, "frozen", False) and exe_path.exists():
        file_size = exe_path.stat().st_size
        if file_size > FOOTER_SIZE:
            with exe_path.open("rb") as f:
                f.seek(file_size - FOOTER_SIZE)
                magic, zip_offset, zip_size = struct.unpack(FOOTER_FMT, f.read(FOOTER_SIZE))
            if magic == FOOTER_MAGIC and zip_offset + zip_size <= file_size - FOOTER_SIZE:
                stream = _AppendedSliceReader(exe_path, zip_offset, zip_size)
                return zipfile.ZipFile(io.BufferedReader(stream), "r")

    # Fallback: bundled in _MEIPASS or local build folder
    fallback = _bundle_root() / "Tuner.ai-app.zip"
    if not fallback.exists():
        fallback = Path(__file__).resolve().parents[2] / "build" / "Tuner.ai-app.zip"
    if not fallback.exists():
        raise FileNotFoundError("Bundled application payload was not found.")
    return zipfile.ZipFile(fallback, "r")


def _bundle_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parent


def _install_dir() -> Path:
    local_app = os.environ.get("LOCALAPPDATA")
    if local_app:
        return Path(local_app) / APP_NAME
    return Path.home() / APP_NAME


def _kill_running_app(target_exe: Path) -> None:
    if sys.platform != "win32":
        return
    subprocess.run(
        ["taskkill", "/F", "/T", "/IM", "Tuner.ai.exe"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    for _ in range(30):
        if not target_exe.exists():
            return
        try:
            with target_exe.open("ab"):
                return
        except PermissionError:
            time.sleep(0.2)


def _create_shortcut(target_exe: Path, icon_path: Path) -> Path:
    import win32com.client

    ws = win32com.client.Dispatch("WScript.Shell")
    desktop_dir = Path(ws.SpecialFolders("Desktop"))
    desktop_dir.mkdir(parents=True, exist_ok=True)
    shortcut_path = desktop_dir / f"{APP_NAME}.lnk"

    sc = ws.CreateShortcut(str(shortcut_path))
    sc.TargetPath = str(target_exe)
    sc.WorkingDirectory = str(target_exe.parent)
    sc.IconLocation = f"{icon_path},0"
    sc.Description = "Tuner.ai - Local LLM Fine-Tuning"
    sc.Save()
    return shortcut_path


def main() -> None:
    target_dir = _install_dir()
    is_update = (target_dir / "Tuner.ai.exe").exists()

    root = tk.Tk()
    root.title(f"{APP_NAME} Setup ({APP_VERSION})")
    root.geometry("500x375")
    root.resizable(False, False)
    root.configure(bg="#f4f7fc")

    ico_src = _bundle_root() / "Tuner.ai.ico"
    if ico_src.exists():
        try:
            root.iconbitmap(str(ico_src))
        except Exception:
            pass

    frame = tk.Frame(root, bg="#f4f7fc", padx=24, pady=20)
    frame.pack(fill="both", expand=True)

    tk.Label(
        frame,
        text="Update Tuner.ai" if is_update else "Install Tuner.ai",
        font=("Segoe UI", 16, "bold"),
        bg="#f4f7fc",
        fg="#0f172a",
    ).pack(anchor="w")

    sub_text = (
        "Existing installation detected. Your projects, datasets, and downloaded models will be preserved."
        if is_update
        else "Installs Tuner.ai locally with zero Python setup required."
    )
    tk.Label(
        frame,
        text=sub_text,
        font=("Segoe UI", 9),
        bg="#f4f7fc",
        fg="#475569",
        wraplength=420,
        justify="left",
    ).pack(anchor="w", pady=(4, 12))

    tk.Label(
        frame,
        text=f"Install folder: {target_dir}",
        font=("Consolas", 8),
        bg="#e8f0fe",
        fg="#1e293b",
        padx=8,
        pady=5,
    ).pack(fill="x", pady=(0, 14))

    create_shortcut_var = tk.BooleanVar(value=True)
    keep_awake_var = tk.BooleanVar(value=True)
    launch_after_var = tk.BooleanVar(value=True)

    tk.Checkbutton(
        frame,
        text="Create Desktop shortcut (with Tuner.ai icon)",
        variable=create_shortcut_var,
        bg="#f4f7fc",
        fg="#0f172a",
        font=("Segoe UI", 9),
        activebackground="#f4f7fc",
    ).pack(anchor="w", pady=2)

    tk.Checkbutton(
        frame,
        text="Allow background training when window or laptop lid is closed",
        variable=keep_awake_var,
        bg="#f4f7fc",
        fg="#0f172a",
        font=("Segoe UI", 9),
        activebackground="#f4f7fc",
    ).pack(anchor="w", pady=2)

    tk.Checkbutton(
        frame,
        text="Launch Tuner.ai after installation",
        variable=launch_after_var,
        bg="#f4f7fc",
        fg="#0f172a",
        font=("Segoe UI", 9),
        activebackground="#f4f7fc",
    ).pack(anchor="w", pady=2)

    progress = ttk.Progressbar(frame, mode="determinate", maximum=100)
    progress.pack(fill="x", pady=(16, 8))

    status_lbl = tk.Label(frame, text="Ready", font=("Segoe UI", 8), bg="#f4f7fc", fg="#64748b")
    status_lbl.pack(anchor="w")

    def run_install() -> None:
        install_btn.config(state="disabled")

        def _set_ui(pct: int, text: str) -> None:
            root.after(0, lambda: (progress.configure(value=pct), status_lbl.config(text=text)))

        def _worker() -> None:
            try:
                _set_ui(8, "Stopping running Tuner.ai processes...")
                _kill_running_app(target_dir / "Tuner.ai.exe")

                target_dir.mkdir(parents=True, exist_ok=True)
                for sub in ("app-data", "projects", "runtime", "runtime/model-cache", "runtime/logs"):
                    (target_dir / sub).mkdir(parents=True, exist_ok=True)

                old_internal = target_dir / "_internal"
                if old_internal.exists():
                    _set_ui(16, "Cleaning previous runtime files...")
                    shutil.rmtree(old_internal, ignore_errors=True)

                _set_ui(22, "Extracting Tuner.ai application files...")
                with _open_embedded_zip() as zf:
                    members = zf.infolist()
                    total = max(1, len(members))
                    last_ui = time.monotonic()
                    for idx, member in enumerate(members, start=1):
                        zf.extract(member, target_dir)
                        now = time.monotonic()
                        if now - last_ui >= 0.15 or idx == total:
                            last_ui = now
                            pct = 22 + int((idx / total) * 68)
                            _set_ui(pct, f"Extracting files ({idx:,} / {total:,})...")

                if ico_src.exists():
                    shutil.copy2(ico_src, target_dir / "Tuner.ai.ico")

                settings_path = target_dir / "app-data" / "settings.json"
                settings_data = {}
                if settings_path.exists():
                    try:
                        settings_data = json.loads(settings_path.read_text(encoding="utf-8"))
                    except Exception:
                        settings_data = {}
                settings_data.setdefault("local_only_mode", True)
                settings_data.setdefault("allow_model_downloads", True)
                settings_data.setdefault("helper_model_id", "qwen2.5-1.5b-instruct")
                settings_data["keep_awake_during_training"] = bool(keep_awake_var.get())
                settings_path.write_text(json.dumps(settings_data, indent=2), encoding="utf-8")

                if create_shortcut_var.get():
                    _set_ui(95, "Creating Desktop shortcut...")
                    _create_shortcut(
                        target_dir / "Tuner.ai.exe",
                        target_dir / "Tuner.ai.ico",
                    )

                _set_ui(100, "Installation complete!")

                def _finish() -> None:
                    if launch_after_var.get():
                        subprocess.Popen(
                            [str(target_dir / "Tuner.ai.exe")],
                            cwd=str(target_dir),
                            close_fds=True,
                        )
                    else:
                        messagebox.showinfo(APP_NAME, f"{APP_NAME} has been installed to:\n{target_dir}")
                    root.destroy()

                root.after(150, _finish)
            except Exception as exc:
                err_msg = str(exc) or repr(exc)
                root.after(
                    0,
                    lambda: (
                        messagebox.showerror("Installation Error", err_msg),
                        install_btn.config(state="normal"),
                    ),
                )

        threading.Thread(target=_worker, daemon=True).start()

    install_btn = tk.Button(
        frame,
        text="Update Now" if is_update else "Install Tuner.ai",
        command=run_install,
        bg="#0f172a",
        fg="white",
        font=("Segoe UI", 10, "bold"),
        relief="flat",
        padx=18,
        pady=7,
        cursor="hand2",
    )
    install_btn.pack(anchor="e", pady=(6, 0))

    root.mainloop()


if __name__ == "__main__":
    main()
