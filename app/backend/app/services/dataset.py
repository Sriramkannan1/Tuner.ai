from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

from app.database.models import SourceDocument
from app.services.dataset_intelligence import (
    KnowledgeUnit,
    classify_document_categories,
    estimate_tokens,
    extract_knowledge_units,
    hierarchical_semantic_chunk,
    verify_and_score_record,
)

_TASK_LABELS = {
    "policy_rule": "Factual Knowledge",
    "general_fact": "Factual Knowledge",
    "explanation": "Explanation",
    "procedure": "Procedural Guidance",
    "condition_exception": "Conditional Reasoning",
    "role_responsibility": "Role-Based Assistance",
    "numerical_constraint": "Numerical & Policy Rule",
    "table_fact": "Structured Table Fact",
}


def _build_task_prompt(unit: KnowledgeUnit) -> tuple[str, str]:
    """
    Returns (task_family_label, human_realistic_prompt) tailored to the KnowledgeUnit type.
    """
    subj = unit.subject
    ut = unit.unit_type
    task_family = _TASK_LABELS.get(ut, "Factual Knowledge")

    if ut == "procedure":
        prompt = f"What is the documented procedure for {subj}?"
    elif ut == "condition_exception":
        prompt = f"What conditions or exceptions apply to {subj}?"
    elif ut == "role_responsibility":
        prompt = f"Who is responsible for {subj}, and what are their duties?"
    elif ut == "numerical_constraint":
        prompt = f"What are the specific limits, timelines, or numerical requirements for {subj}?"
    elif ut == "table_fact":
        prompt = f"What details are specified in the {subj} schedule or table?"
    elif ut == "explanation":
        prompt = f"Provide a clear overview of the policy on {subj}."
    else:
        prompt = f"What does the policy state regarding {subj}?"

    return task_family, prompt


def format_unit_to_schema(unit: KnowledgeUnit, style: str) -> tuple[dict[str, Any], str, str, str]:
    """
    Converts a KnowledgeUnit into the requested JSONL schema while preserving
    task diversity. Returns (record_json, task_family, prompt_text, answer_text).
    """
    task_family, prompt_text = _build_task_prompt(unit)
    clean_answer = unit.text.strip()

    if style == "qa":
        return {"question": prompt_text, "answer": clean_answer}, task_family, prompt_text, clean_answer

    if style == "conversation":
        return (
            {
                "messages": [
                    {"role": "user", "content": prompt_text},
                    {"role": "assistant", "content": clean_answer},
                ]
            },
            task_family,
            prompt_text,
            clean_answer,
        )

    if style == "completion":
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean_answer) if s.strip()]
        if len(sentences) >= 2:
            split_idx = max(1, len(sentences) // 3)
            prefix = " ".join(sentences[:split_idx]).strip()
            suffix = " ".join(sentences[split_idx:]).strip()
        else:
            split_at = clean_answer.find(" ", max(30, min(len(clean_answer) // 3, 160)))
            if split_at == -1:
                split_at = max(10, len(clean_answer) // 2)
            prefix = clean_answer[:split_at].strip()
            suffix = clean_answer[split_at:].strip()
        return {"prompt": prefix, "completion": suffix}, task_family, prefix, suffix

    # Default: instruction
    return (
        {"instruction": prompt_text, "input": "", "output": clean_answer},
        task_family,
        prompt_text,
        clean_answer,
    )


def validate_record_schema(record: dict[str, Any], style: str) -> tuple[bool, str | None]:
    if not isinstance(record, dict):
        return False, "Record must be a JSON object."

    if style == "instruction":
        inst = record.get("instruction")
        out = record.get("output")
        if not isinstance(inst, str) or not inst.strip():
            return False, "Missing or empty 'instruction' field."
        if not isinstance(out, str) or len(out.strip()) < 20:
            return False, "'output' must be a non-empty string of at least 20 characters."
        return True, None

    if style == "qa":
        q = record.get("question")
        a = record.get("answer")
        if not isinstance(q, str) or not q.strip():
            return False, "Missing or empty 'question' field."
        if not isinstance(a, str) or len(a.strip()) < 20:
            return False, "'answer' must be a non-empty string of at least 20 characters."
        return True, None

    if style == "conversation":
        msgs = record.get("messages")
        if not isinstance(msgs, list) or len(msgs) < 2:
            return False, "'messages' must contain at least user and assistant turns."
        for m in msgs:
            if not isinstance(m, dict) or m.get("role") not in {"system", "user", "assistant"}:
                return False, "Each message must have a valid 'role' (system, user, assistant)."
            if not isinstance(m.get("content"), str) or not m["content"].strip():
                return False, "Each message must have non-empty 'content'."
        return True, None

    if style == "completion":
        p = record.get("prompt")
        c = record.get("completion")
        if not isinstance(p, str) or not p.strip():
            return False, "Missing or empty 'prompt' field."
        if not isinstance(c, str) or len(c.strip()) < 10:
            return False, "'completion' must be at least 10 characters."
        return True, None

    return False, f"Unsupported dataset style: {style}"


def _jaccard_similar(tokens_a: set[str], tokens_b: set[str]) -> float:
    if not tokens_a or not tokens_b:
        return 0.0
    return len(tokens_a & tokens_b) / len(tokens_a | tokens_b)


def generate_records_from_documents(
    docs: list[SourceDocument],
    style: str,
    max_records_per_chunk: int = 3,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """
    7-stage Enterprise Adaptive Dataset Generation Pipeline:
    1. Document intelligence (multi-label category classification)
    2. Hierarchical token-aware semantic chunking
    3. Knowledge unit decomposition
    4. Adaptive multi-task example generation
    5. Evidence-grounded verification & quality scoring
    6. Semantic deduplication & section-grouped train/val/eval splitting
    7. Quality scorecard computation
    """
    generated: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()
    recent_answer_tokens: list[set[str]] = []
    task_counts: Counter[str] = Counter()
    category_counts: Counter[str] = Counter()
    total_tokens = 0

    for doc in docs:
        if not doc.extracted_path:
            continue
        ext_path = Path(doc.extracted_path)
        if not ext_path.exists():
            continue
        text = ext_path.read_text(encoding="utf-8")
        doc_categories = classify_document_categories(text)
        primary_cat = doc_categories[0]
        chunks = hierarchical_semantic_chunk(text)

        for chunk_idx, (loc, heading, chunk_text) in enumerate(chunks):
            units = extract_knowledge_units(chunk_text, loc, heading, doc_categories)
            # Group split by section/chunk index (80% train, 10% val, 10% eval) to prevent leakage
            mod = chunk_idx % 10
            split_group = "eval" if mod == 9 else ("val" if mod == 8 else "train")

            # Use up to max(3, max_records_per_chunk) distinct knowledge units per chunk
            limit = max(3, max_records_per_chunk)
            for unit in units[:limit]:
                rec, task_family, prompt_txt, answer_txt = format_unit_to_schema(unit, style)
                canonical = json.dumps(rec, sort_keys=True, ensure_ascii=False)
                is_exact_dup = canonical in seen_hashes
                seen_hashes.add(canonical)

                ans_toks = set(re.findall(r"[a-z0-9]{3,}", answer_txt.lower()))
                is_sem_dup = is_exact_dup or any(
                    _jaccard_similar(ans_toks, prev) >= 0.88 for prev in recent_answer_tokens[-40:]
                )
                if not is_sem_dup:
                    recent_answer_tokens.append(ans_toks)

                is_valid, schema_err = validate_record_schema(rec, style)
                q_score, ver_status, ver_reason = verify_and_score_record(
                    prompt_txt, answer_txt, chunk_text, is_sem_dup, is_valid
                )
                if not is_valid:
                    ver_reason = schema_err or ver_reason

                # Map verification status to review_status
                review_status = (
                    "rejected"
                    if ver_status == "rejected"
                    else ("approved" if ver_status == "verified" else "needs_review")
                )

                total_tokens += estimate_tokens(f"{prompt_txt} {answer_txt}")
                task_counts[task_family] += 1
                category_counts[primary_cat] += 1

                quote = answer_txt[:220].strip() + ("..." if len(answer_txt) > 220 else "")
                generated.append(
                    {
                        "record_json": rec,
                        "source_document_id": doc.id,
                        "source_document_name": doc.original_name,
                        "source_location": f"{loc} · {heading}" if heading else loc,
                        "review_status": review_status,
                        "validation_error": None if ver_status == "verified" else ver_reason,
                        "task_family": task_family,
                        "document_category": primary_cat,
                        "quality_score": q_score,
                        "evidence_quote": quote,
                        "split_group": split_group,
                    }
                )

    avg_score = (
        round(sum(g["quality_score"] for g in generated) / len(generated), 1)
        if generated
        else 0.0
    )
    verified_cnt = sum(1 for g in generated if g["review_status"] == "approved")
    review_cnt = sum(1 for g in generated if g["review_status"] == "needs_review")
    rejected_cnt = sum(1 for g in generated if g["review_status"] == "rejected")

    scorecard = {
        "overall_score": avg_score,
        "verified_count": verified_cnt,
        "needs_review_count": review_cnt,
        "rejected_count": rejected_cnt,
        "estimated_tokens": total_tokens,
        "task_distribution": dict(task_counts),
        "category_distribution": dict(category_counts),
        "split_counts": {
            "train": sum(1 for g in generated if g["split_group"] == "train"),
            "val": sum(1 for g in generated if g["split_group"] == "val"),
            "eval": sum(1 for g in generated if g["split_group"] == "eval"),
        },
    }
    return generated, scorecard
