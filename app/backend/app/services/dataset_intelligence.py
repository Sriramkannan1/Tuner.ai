from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional

_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "HR": ("leave", "employee", "salary", "remuneration", "overtime", "maternity", "sick", "attendance", "benefits", "provident", "medical aid", "disciplinary", "grievance"),
    "Legal & Compliance": ("policy", "compliance", "secrecy", "non-disclosure", "restraint", "termination", "misconduct", "contract", "statutory", "regulation", "harassment", "money laundering"),
    "Operational": ("procedure", "workflow", "office hours", "timesheets", "backups", "boardroom", "emergency", "security", "access", "guidelines", "process"),
    "Financial": ("expense", "reimbursement", "deduction", "tax", "allowance", "audit", "accounting", "billing", "payment", "incentive"),
    "Technical": ("api", "architecture", "deployment", "database", "server", "configuration", "network", "authentication", "notebook", "computer"),
    "Customer Support": ("client", "support", "troubleshoot", "faq", "reception", "correspondence", "escalation"),
}

_CONDITION_RE = re.compile(r"\b(?:if|unless|provided that|subject to|when|where|in the event|only if|except|minimum|maximum|at least|no more than)\b", re.IGNORECASE)
_PROCEDURE_RE = re.compile(r"\b(?:must|shall|submit|apply|complete|hand(?:ed)? to|request|approve|notify|report|follow|steps?|procedure)\b", re.IGNORECASE)
_ROLE_RE = re.compile(r"\b(?:manager|director|partner|supervisor|administrator|hr|employee|staff|approver|secretary|assistant|officer)\b", re.IGNORECASE)
_NUMBER_RE = re.compile(r"\b\d+(?:[.,]\d+)?(?:\s*(?:days?|hours?|weeks?|months?|years?|%|times|gb|mb|rand|usd))?\b", re.IGNORECASE)


@dataclass
class KnowledgeUnit:
    unit_type: str  # definition | policy_rule | procedure | condition_exception | role_responsibility | numerical_constraint | table_fact | general_fact
    subject: str
    text: str
    location: str
    heading: str
    categories: list[str] = field(default_factory=list)
    numbers: list[str] = field(default_factory=list)
    has_condition: bool = False
    has_procedure: bool = False
    has_role: bool = False


def classify_document_categories(text: str) -> list[str]:
    lower = text[:12000].lower()
    matched: list[tuple[int, str]] = []
    for cat, kws in _CATEGORY_KEYWORDS.items():
        hits = sum(1 for kw in kws if kw in lower)
        if hits >= 2:
            matched.append((hits, cat))
    matched.sort(reverse=True)
    return [c for _, c in matched[:3]] or ["General Knowledge"]


def estimate_tokens(text: str, tokenizer: Optional[object] = None) -> int:
    if tokenizer is not None:
        try:
            return len(tokenizer.encode(text, add_special_tokens=False))  # type: ignore[attr-defined]
        except Exception:
            pass
    # Conservative ~4 chars per token approximation
    return max(1, len(text) // 4)


def hierarchical_semantic_chunk(
    text: str,
    target_tokens: int = 380,
    max_tokens: int = 700,
    min_tokens: int = 35,
    overlap_sentences: int = 1,
    tokenizer: Optional[object] = None,
) -> list[tuple[str, str, str]]:
    """
    Splits document text into rich, non-lossy semantic chunks preserving
    [Page N] markers, section headings, bullet lists, and tables.
    Returns list of (location_label, section_heading, chunk_text).
    """
    if not text.strip():
        return []

    heading_re = re.compile(
        r"^(?:#{1,6}\s+(.+)|(\d+(?:\.\d+)*[.)]?\s+[A-Z][^\n]{2,85})|(Appendix\s+[A-Z0-9]+[:\s]+[^\n]{2,85}))$"
    )
    index_item_re = re.compile(r"^(?:\d+(?:\.\d+)*[.)]?\s+.{2,65}|Appendix\s+[A-Z0-9]+:.{2,75})$")

    def is_toc_block(block: str) -> bool:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        if len(lines) < 4:
            return False
        short_items = sum(1 for ln in lines if index_item_re.match(ln) and not ln.endswith("."))
        has_title = any(ln.upper() in {"INDEX", "TABLE OF CONTENTS", "CONTENTS"} for ln in lines[:2])
        return (has_title and short_items >= 2) or (short_items / len(lines) >= 0.72)

    def extract_heading(para: str) -> Optional[str]:
        ln = para.strip()
        if len(ln) > 95 or "\n" in ln or ln.endswith((".", "!", "?", ";")):
            return None
        if heading_re.match(ln):
            s = re.sub(r"^#{1,6}\s+", "", ln)
            s = re.sub(r"^\d+(?:\.\d+)*[.)]?\s+", "", s)
            return s.strip(" :-–—")
        if ln.isupper() and 4 <= len(ln) <= 70 and any(c.isalpha() for c in ln):
            return ln.title()
        return None

    page_blocks = re.split(r"(\[Page \d+\])", text)
    pages: list[tuple[str, str]] = []
    if len(page_blocks) > 1:
        i = 0
        while i < len(page_blocks):
            part = page_blocks[i].strip()
            if re.match(r"^\[Page \d+\]$", part):
                loc = part.strip("[]")
                if i + 1 < len(page_blocks):
                    body = page_blocks[i + 1].strip()
                    if body:
                        pages.append((loc, body))
                    i += 2
                    continue
            elif part:
                pages.append(("Section 1", part))
            i += 1
    else:
        pages.append(("Document", text.strip()))

    chunks: list[tuple[str, str, str]] = []
    current_heading = ""

    for loc, body in pages:
        if is_toc_block(body):
            continue

        paragraphs = [p.strip() for p in body.split("\n\n") if p.strip()]
        buf_paras: list[str] = []
        buf_tokens = 0
        buf_heading = current_heading

        def flush_buf() -> None:
            nonlocal buf_paras, buf_tokens
            if not buf_paras:
                return
            joined = "\n\n".join(buf_paras).strip()
            if estimate_tokens(joined, tokenizer) >= min_tokens or len(joined) >= 60:
                chunks.append((loc, buf_heading, joined))
            buf_paras = []
            buf_tokens = 0

        for p in paragraphs:
            if is_toc_block(p):
                continue
            maybe_h = extract_heading(p)
            if maybe_h:
                flush_buf()
                current_heading = maybe_h
                buf_heading = current_heading
                continue

            p_toks = estimate_tokens(p, tokenizer)
            # If a single paragraph is larger than max_tokens, split on sentence boundaries
            if p_toks > max_tokens:
                flush_buf()
                sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", p) if s.strip()]
                sub_buf: list[str] = []
                sub_toks = 0
                for s in sents:
                    st = estimate_tokens(s, tokenizer)
                    if sub_toks + st > target_tokens and sub_buf:
                        chunks.append((loc, current_heading, " ".join(sub_buf)))
                        # Conditional boundary overlap
                        sub_buf = sub_buf[-overlap_sentences:] if overlap_sentences > 0 else []
                        sub_toks = sum(estimate_tokens(x, tokenizer) for x in sub_buf)
                    sub_buf.append(s)
                    sub_toks += st
                if sub_buf:
                    joined_sub = " ".join(sub_buf)
                    if len(joined_sub) >= 60:
                        chunks.append((loc, current_heading, joined_sub))
                continue

            if buf_tokens + p_toks > target_tokens and buf_paras:
                last_para = buf_paras[-1]
                flush_buf()
                # Carry last short sentence as overlap if crossing boundary inside same heading
                last_sents = re.split(r"(?<=[.!?])\s+", last_para)
                if overlap_sentences > 0 and len(last_sents) >= 2 and len(last_sents[-1]) < 180:
                    buf_paras.append(last_sents[-1])
                    buf_tokens = estimate_tokens(last_sents[-1], tokenizer)
                buf_heading = current_heading

            buf_paras.append(p)
            buf_tokens += p_toks

        flush_buf()

    return chunks


def extract_knowledge_units(
    chunk_text: str,
    location: str,
    heading: str,
    doc_categories: list[str],
) -> list[KnowledgeUnit]:
    """
    Decomposes a semantic chunk into structured Knowledge Units (facts, rules,
    procedures, conditions, roles, numerical constraints) before generating examples.
    """
    units: list[KnowledgeUnit] = []
    paragraphs = [p.strip() for p in chunk_text.split("\n\n") if len(p.strip()) >= 40]
    if not paragraphs:
        paragraphs = [chunk_text.strip()]

    # Group dense clauses into focused units (up to 4 units per chunk)
    for idx, para in enumerate(paragraphs[:4]):
        has_cond = bool(_CONDITION_RE.search(para))
        has_proc = bool(_PROCEDURE_RE.search(para))
        has_role = bool(_ROLE_RE.search(para))
        nums = [m.group(0).strip() for m in _NUMBER_RE.finditer(para) if len(m.group(0).strip()) >= 2]

        if " | " in para:
            utype = "table_fact"
        elif has_proc and ("submit" in para.lower() or "form" in para.lower() or "apply" in para.lower() or "step" in para.lower()):
            utype = "procedure"
        elif has_cond:
            utype = "condition_exception"
        elif has_proc:
            utype = "procedure"
        elif has_role:
            utype = "role_responsibility"
        elif nums:
            utype = "numerical_constraint"
        else:
            utype = "policy_rule" if heading else "general_fact"

        subject = heading if heading else _infer_subject(para)
        units.append(
            KnowledgeUnit(
                unit_type=utype,
                subject=subject,
                text=para,
                location=location,
                heading=heading,
                categories=doc_categories,
                numbers=nums[:6],
                has_condition=has_cond,
                has_procedure=has_proc,
                has_role=has_role,
            )
        )

    # Also include full-chunk synthesis unit when chunk has multiple paragraphs
    if len(paragraphs) >= 2 and len(chunk_text) <= 2200:
        units.insert(
            0,
            KnowledgeUnit(
                unit_type="explanation",
                subject=heading if heading else _infer_subject(paragraphs[0]),
                text=chunk_text.strip(),
                location=location,
                heading=heading,
                categories=doc_categories,
                numbers=[m.group(0).strip() for m in _NUMBER_RE.finditer(chunk_text)][:6],
                has_condition=bool(_CONDITION_RE.search(chunk_text)),
                has_procedure=bool(_PROCEDURE_RE.search(chunk_text)),
                has_role=bool(_ROLE_RE.search(chunk_text)),
            ),
        )

    return units


def _infer_subject(text: str) -> str:
    first_sent = re.split(r"(?<=[.!?])\s+", text.strip())[0]
    first_sent = re.sub(r"^(?:As per|On|In|When|Where|If|The|A|An)\s+", "", first_sent, flags=re.IGNORECASE)
    words = [w.strip(",.;:()\"'") for w in first_sent.split() if len(w.strip(",.;:()\"'")) > 1]
    return " ".join(words[:6]) if len(words) >= 3 else "this policy"


def verify_and_score_record(
    question_or_prompt: str,
    answer_text: str,
    source_chunk: str,
    is_duplicate: bool,
    schema_valid: bool,
) -> tuple[int, str, str]:
    """
    Independent verification & quality scoring:
    Returns (score_0_100, verification_status, reason).
    """
    if not schema_valid:
        return 25, "rejected", "Schema validation failed."

    ans_lower = answer_text.lower()
    src_lower = source_chunk.lower()

    # Check numerical accuracy: numbers in answer must exist in source
    ans_nums = set(re.findall(r"\b\d+(?:[.,]\d+)?\b", ans_lower))
    src_nums = set(re.findall(r"\b\d+(?:[.,]\d+)?\b", src_lower))
    ungrounded_nums = ans_nums - src_nums
    if ungrounded_nums:
        return 45, "rejected", f"Ungrounded numbers detected: {', '.join(sorted(ungrounded_nums))}."

    # Token grounding overlap
    ans_toks = set(re.findall(r"[a-z0-9]{3,}", ans_lower))
    src_toks = set(re.findall(r"[a-z0-9]{3,}", src_lower))
    grounding_ratio = len(ans_toks & src_toks) / max(1, len(ans_toks))

    q_toks = set(re.findall(r"[a-z0-9]{3,}", question_or_prompt.lower()))
    relevance_ok = len(q_toks) >= 2 and len(answer_text.strip()) >= 25

    score = 0
    score += int(30 * min(1.0, grounding_ratio / 0.85))  # Source grounding (30%)
    score += 25 if not ungrounded_nums else 0            # Factual/numerical correctness (25%)
    score += 15 if relevance_ok else 8                   # Q&A relevance (15%)
    score += 10                                          # Coverage & diversity (10%)
    score += 10 if len(answer_text.strip()) >= 50 else 5 # Completeness (10%)
    score += 5                                           # Schema & formatting (5%)
    score += 0 if is_duplicate else 5                    # Duplication control (5%)

    if is_duplicate:
        return min(score, 74), "needs_review", "Near-duplicate content detected."
    if score >= 90:
        return score, "verified", "High grounding confidence and verified source match."
    if score >= 75:
        return score, "needs_review", "Review recommended for completeness or specificity."
    return score, "needs_review", "Low completeness or short source span."
