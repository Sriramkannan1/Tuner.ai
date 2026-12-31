from __future__ import annotations

import hashlib
import re
from collections import Counter
from pathlib import Path
from typing import Tuple

from pypdf import PdfReader
from docx import Document as DocxDocument

from app.core.config import ALLOWED_EXTENSIONS


def sanitize_filename(name: str) -> str:
    base = Path(name).name
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return safe[:120] or "document"


def compute_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _is_separator_or_noise_line(line: str) -> bool:
    s = line.strip()
    if not s:
        return False
    # Lines made mostly of underscores, dashes, equals, asterisks, or dots
    if re.fullmatch(r"[_\-=*~.\s]{4,}", s):
        return True
    # Standalone page numbers like "- 4 -", "Page 4", "4"
    if re.fullmatch(r"[-–—\s]*(?:page\s*)?\d{1,4}(?:\s*of\s*\d{1,4})?[-–—\s]*", s, re.IGNORECASE):
        return True
    return False


def _canonical_header_key(line: str) -> str:
    # Normalize digits so "COMPANY INC. - 1 -" and "COMPANY INC. - 2 -" match
    s = re.sub(r"\d+", "#", line.strip())
    s = re.sub(r"\s+", " ", s)
    return s.lower()


def _strip_repeated_headers_footers(pages: list[str]) -> list[str]:
    if len(pages) < 2:
        return pages

    line_page_counts: Counter[str] = Counter()
    for page_txt in pages:
        seen_on_page: set[str] = set()
        for raw_ln in page_txt.splitlines():
            ln = raw_ln.strip()
            if not ln or _is_separator_or_noise_line(ln):
                continue
            key = _canonical_header_key(ln)
            if len(key) >= 4 and key not in seen_on_page:
                seen_on_page.add(key)
                line_page_counts[key] += 1

    threshold = max(2, int(len(pages) * 0.35))
    repeated_keys = {k for k, cnt in line_page_counts.items() if cnt >= threshold}

    cleaned_pages: list[str] = []
    for page_txt in pages:
        kept: list[str] = []
        for raw_ln in page_txt.splitlines():
            ln = raw_ln.strip()
            if _is_separator_or_noise_line(ln):
                continue
            if ln and _canonical_header_key(ln) in repeated_keys:
                continue
            kept.append(raw_ln)
        cleaned_pages.append("\n".join(kept))
    return cleaned_pages


def normalize_text(text: str) -> str:
    raw_lines = text.splitlines()
    cleaned_lines: list[str] = []
    for line in raw_lines:
        if _is_separator_or_noise_line(line):
            continue
        s = re.sub(r"[ \t]+", " ", line).strip()
        cleaned_lines.append(s)

    # Re-join soft-wrapped lines inside paragraphs while preserving headings & bullet lists
    paragraphs: list[str] = []
    buf: list[str] = []

    def flush_buf() -> None:
        if buf:
            paragraphs.append(" ".join(buf))
            buf.clear()

    heading_or_list_re = re.compile(
        r"^(?:#{1,6}\s+|\d+(?:\.\d+)*[.)]?\s+[A-Z]|[-•*]\s+|Appendix\s+[A-Z0-9]+[:\s])"
    )

    for s in cleaned_lines:
        if not s:
            flush_buf()
            continue
        if heading_or_list_re.match(s):
            flush_buf()
            buf.append(s)
            # If it looks like a short standalone heading, keep it on its own line
            if len(s) < 90 and not s.endswith("."):
                flush_buf()
            continue
        if buf and not buf[-1].endswith((".", "!", "?", ":", ";")):
            buf.append(s)
        else:
            if buf:
                flush_buf()
            buf.append(s)

    flush_buf()
    result = "\n\n".join(paragraphs)
    result = re.sub(r"\n{3,}", "\n\n", result)
    return result.strip()


def extract_document_text(
    file_path: Path, ext: str
) -> Tuple[str, str, int, str | None, str | None]:
    """
    Returns (extracted_text, extraction_method, page_count, warning_message, error_message)
    """
    ext = ext.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return "", "unsupported", 0, None, f"Unsupported file format: {ext}"

    try:
        if ext == ".pdf":
            reader = PdfReader(str(file_path))
            if reader.is_encrypted:
                return (
                    "",
                    "pypdf",
                    len(reader.pages),
                    None,
                    "This PDF is password-protected or encrypted. Please unlock it before importing.",
                )
            raw_pages: list[str] = []
            page_warnings = 0
            for page in reader.pages:
                try:
                    txt = page.extract_text() or ""
                except Exception:
                    page_warnings += 1
                    txt = ""
                raw_pages.append(txt)

            stripped_pages = _strip_repeated_headers_footers(raw_pages)
            pages_text: list[str] = []
            for idx, page_txt in enumerate(stripped_pages, start=1):
                cleaned = normalize_text(page_txt)
                if cleaned:
                    pages_text.append(f"[Page {idx}]\n{cleaned}")

            combined = "\n\n".join(pages_text)
            if not combined:
                return (
                    "",
                    "pypdf",
                    len(reader.pages),
                    "No selectable text was found. This PDF may be scanned or image-only (OCR is not enabled).",
                    None,
                )
            warn = (
                f"{page_warnings} page(s) had unreadable font encoding and were skipped."
                if page_warnings > 0
                else None
            )
            return combined, "pypdf", len(reader.pages), warn, None

        if ext == ".docx":
            doc = DocxDocument(str(file_path))
            parts: list[str] = []
            for para in doc.paragraphs:
                t = para.text.strip()
                if not t or _is_separator_or_noise_line(t):
                    continue
                style_name = (para.style.name or "").lower() if para.style else ""
                if "heading" in style_name and not t.startswith("#"):
                    parts.append(f"## {t}")
                else:
                    parts.append(t)
            for table in doc.tables:
                for row in table.rows:
                    row_vals = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                    if row_vals:
                        parts.append(" | ".join(row_vals))
            combined = normalize_text("\n\n".join(parts))
            if not combined:
                return "", "python-docx", 1, "The DOCX file appears to be empty.", None
            return combined, "python-docx", max(1, len(parts) // 15 + 1), None, None

        # .txt or .md
        raw = file_path.read_bytes()
        warning = None
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("latin-1", errors="replace")
            warning = "File was not valid UTF-8 and was decoded using Latin-1 fallback."
        combined = normalize_text(text)
        if not combined:
            return "", "utf8-text", 1, "The text file is empty.", None
        return combined, "utf8-text", max(1, len(combined) // 2500 + 1), warning, None

    except Exception as exc:
        return "", "failed", 0, None, f"Extraction failed: {exc}"
