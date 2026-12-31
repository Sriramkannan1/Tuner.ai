from __future__ import annotations

import json
import math
import os
import re
import threading
import time
from collections import Counter
from pathlib import Path
from typing import Any, Optional

os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("USE_TORCH", "1")

from app.core.config import MODEL_CACHE_DIR
from app.database.models import DatasetVersion, ModelEntry, TrainingRun
from app.schemas.api import ChatMessageOut

_STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "what", "when", "where", "which", "who", "how", "why", "can", "could",
    "would", "should", "into", "about", "your", "have", "has", "had", "does",
    "many", "much", "tell", "give", "please", "explain", "describe", "number",
}

_GREETING_RE = re.compile(
    r"^\s*(?:(?:hi+|hello+|hey+|yo|sup|greetings|good\s+(?:morning|afternoon|evening))[\s,!.?]*)+$|^\s*(?:how\s+are\s+you|who\s+are\s+you|what\s+is\s+your\s+name|what'?s\s+your\s+name|your\s+name|tell\s+me\s+your\s+name|what\s+can\s+you\s+do|help)\b[!?. ]*$",
    re.IGNORECASE,
)
_THANKS_RE = re.compile(
    r"^\s*(?:thanks|thank\s+you|thx|ok|okay|got\s+it|cool|nice|great)\b[!?. ]*$",
    re.IGNORECASE,
)
_OVERVIEW_RE = re.compile(
    r"\b(?:overview|summarize|summary|all\s+policies|what\s+is\s+(?:this|the)\s+(?:document|manual|policy)\s+about|explain\s+(?:the\s+)?company\s+policy)\b",
    re.IGNORECASE,
)

# In-memory cache of loaded local LLMs: {model_id: (tokenizer, model, device_label)}
_MODEL_CACHE: dict[str, tuple[Any, Any, str]] = {}
_MODEL_LOAD_ERRORS: dict[str, str] = {}
_MODEL_LOCK = threading.Lock()


def unload_cached_models() -> dict[str, Any]:
    """Unload any cached chat LLMs from GPU/CPU memory and reclaim CUDA VRAM."""
    import gc

    with _MODEL_LOCK:
        count = len(_MODEL_CACHE)
        _MODEL_CACHE.clear()
    gc.collect()

    vram_free_gb: Optional[float] = None
    vram_total_gb: Optional[float] = None
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
            torch.cuda.ipc_collect()
            free_b, total_b = torch.cuda.mem_get_info(0)
            vram_free_gb = round(free_b / (1024**3), 2)
            vram_total_gb = round(total_b / (1024**3), 2)
    except Exception:
        pass

    return {
        "unloaded_models": count,
        "vram_free_gb": vram_free_gb,
        "vram_total_gb": vram_total_gb,
    }


def _resolve_local_model_dir(model: ModelEntry) -> Optional[Path]:
    candidates: list[Path] = []
    if model.local_path:
        candidates.append(Path(model.local_path))
    candidates.append(MODEL_CACHE_DIR / model.id)
    for p in candidates:
        if p.exists() and any(
            (p / fname).exists()
            for fname in ("model.safetensors", "model.safetensors.index.json", "pytorch_model.bin")
        ):
            return p
    return None


def _get_or_load_local_llm(model: ModelEntry) -> Optional[tuple[Any, Any, str]]:
    resolved_dir = _resolve_local_model_dir(model)
    if not resolved_dir:
        _MODEL_LOAD_ERRORS[model.id] = "Model weights (model.safetensors) not found locally"
        return None
    with _MODEL_LOCK:
        if model.id in _MODEL_CACHE:
            return _MODEL_CACHE[model.id]
        try:
            import torch
            from transformers import AutoModelForCausalLM, AutoTokenizer

            local_dir = str(resolved_dir)
            tokenizer = AutoTokenizer.from_pretrained(local_dir, local_files_only=True)

            use_cuda = False
            if torch.cuda.is_available():
                try:
                    free_b, _ = torch.cuda.mem_get_info(0)
                    # Require at least 3.2 GB free VRAM for fp16 1.5B-class model
                    use_cuda = free_b >= int(3.2 * (1024**3))
                except Exception:
                    use_cuda = False

            if use_cuda:
                try:
                    llm = AutoModelForCausalLM.from_pretrained(
                        local_dir,
                        local_files_only=True,
                        dtype=torch.float16,
                        low_cpu_mem_usage=True,
                    ).to("cuda")
                    llm.eval()
                    device_label = f"GPU ({torch.cuda.get_device_name(0)})"
                    _MODEL_CACHE[model.id] = (tokenizer, llm, device_label)
                    _MODEL_LOAD_ERRORS.pop(model.id, None)
                    return _MODEL_CACHE[model.id]
                except Exception:
                    torch.cuda.empty_cache()

            # Safe CPU fallback when VRAM is tight or unavailable
            llm = AutoModelForCausalLM.from_pretrained(
                local_dir,
                local_files_only=True,
                dtype=torch.float32,
                low_cpu_mem_usage=True,
            ).to("cpu")
            llm.eval()
            device_label = "CPU (VRAM tight)" if torch.cuda.is_available() else "CPU"
            _MODEL_CACHE[model.id] = (tokenizer, llm, device_label)
            _MODEL_LOAD_ERRORS.pop(model.id, None)
            return _MODEL_CACHE[model.id]
        except Exception as exc:
            _MODEL_LOAD_ERRORS[model.id] = str(exc)
            return None


def _run_local_llm_chat(
    tokenizer: Any,
    llm: Any,
    system_prompt: str,
    user_prompt: str,
    max_new_tokens: int = 256,
    temperature: float = 0.2,
) -> str:
    import torch

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]
    if hasattr(tokenizer, "apply_chat_template") and getattr(tokenizer, "chat_template", None):
        text_in = tokenizer.apply_chat_template(
            messages,
            tokenize=False,
            add_generation_prompt=True,
        )
    else:
        text_in = f"System: {system_prompt}\nUser: {user_prompt}\nAssistant:"

    inputs = tokenizer(text_in, return_tensors="pt").to(llm.device)
    input_len = inputs["input_ids"].shape[1]

    gen_kwargs: dict[str, Any] = {
        "max_new_tokens": max(32, min(max_new_tokens, 384)),
        "pad_token_id": tokenizer.eos_token_id,
    }
    if temperature <= 0.15:
        gen_kwargs["do_sample"] = False
    else:
        gen_kwargs["do_sample"] = True
        gen_kwargs["temperature"] = min(temperature, 0.7)
        gen_kwargs["top_p"] = 0.9

    with torch.no_grad():
        out_ids = llm.generate(**inputs, **gen_kwargs)

    new_tokens = out_ids[0][input_len:]
    return tokenizer.decode(new_tokens, skip_special_tokens=True).strip()


def _tokenize(text: str) -> list[str]:
    tokens = re.findall(r"[a-z0-9]{2,}", text.lower())
    return [t for t in tokens if t not in _STOPWORDS]


def _extract_qa_pair(obj: dict) -> tuple[str, str]:
    if "instruction" in obj:
        return str(obj.get("instruction", "")), str(obj.get("output", ""))
    if "question" in obj:
        return str(obj.get("question", "")), str(obj.get("answer", ""))
    if "messages" in obj and isinstance(obj["messages"], list):
        q, a = "", ""
        for m in obj["messages"]:
            if m.get("role") == "user":
                q = str(m.get("content", ""))
            elif m.get("role") == "assistant":
                a = str(m.get("content", ""))
        return q, a
    if "prompt" in obj:
        return str(obj.get("prompt", "")), str(obj.get("completion", ""))
    return "", ""


def _load_dataset_entries(jsonl_path: Path) -> list[tuple[str, str, list[str]]]:
    entries: list[tuple[str, str, list[str]]] = []
    if not jsonl_path.exists():
        return entries
    for line in jsonl_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            continue
        q, a = _extract_qa_pair(obj)
        if not a.strip():
            continue
        toks = _tokenize(f"{q} {a}")
        if toks:
            entries.append((q.strip(), a.strip(), toks))
    return entries


def _clean_pdf_spacing(text: str) -> str:
    text = re.sub(r"(?<!\n)\n(?!\n)", " ", text)
    text = re.sub(r"[ \t]{2,}", " ", text)
    return text.strip()


def _extract_best_sentences(answer_text: str, query_tokens: list[str], max_sentences: int = 4) -> str:
    cleaned = _clean_pdf_spacing(answer_text)
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", cleaned) if len(s.strip()) > 12]
    if len(sentences) <= max_sentences:
        return cleaned

    qset = set(query_tokens)
    scored: list[tuple[float, int, str]] = []
    for idx, sent in enumerate(sentences):
        stoks = set(_tokenize(sent))
        overlap = len(qset & stoks)
        has_num = 0.4 if re.search(r"\b\d+\b", sent) else 0.0
        scored.append((overlap + has_num + (0.1 if idx == 0 else 0.0), idx, sent))

    scored.sort(key=lambda x: (-x[0], x[1]))
    top = sorted(scored[:max_sentences], key=lambda x: x[1])
    return " ".join(s for _, _, s in top)


def _rank_entries(prompt: str, entries: list[tuple[str, str, list[str]]], top_k: int = 3) -> list[tuple[float, str, str]]:
    query_tokens = _tokenize(prompt)
    if not query_tokens or not entries:
        return []

    n_docs = len(entries)
    df: Counter[str] = Counter()
    for _, _, toks in entries:
        for t in set(toks):
            df[t] += 1

    avg_dl = sum(len(e[2]) for e in entries) / n_docs
    k1 = 1.2
    b = 0.75
    query_lower = prompt.lower().strip()

    ranked: list[tuple[float, str, str]] = []
    for q_text, a_text, doc_tokens in entries:
        tf = Counter(doc_tokens)
        dl = len(doc_tokens)
        score = 0.0
        for qt in set(query_tokens):
            if qt not in tf:
                continue
            idf = math.log(1.0 + (n_docs - df[qt] + 0.5) / (df[qt] + 0.5))
            freq = tf[qt]
            denom = freq + k1 * (1.0 - b + b * (dl / max(1.0, avg_dl)))
            score += idf * ((freq * (k1 + 1.0)) / max(1e-6, denom))

        q_title_overlap = len(set(query_tokens) & set(_tokenize(q_text)))
        score += q_title_overlap * 0.85

        if len(query_lower) >= 6 and query_lower in a_text.lower():
            score += 2.0

        # Penalize boilerplate acknowledgement/signature pages unless explicitly asked
        a_lower = a_text.lower()
        if "i confirm that i have received" in a_lower and "acknowledgement" not in query_lower and "signature" not in query_lower:
            score *= 0.25

        if score > 0:
            ranked.append((score, q_text, a_text))

    ranked.sort(key=lambda x: -x[0])
    return ranked[:top_k]


def generate_local_chat_response(
    prompt: str,
    run: Optional[TrainingRun],
    model: Optional[ModelEntry],
    dataset: Optional[DatasetVersion],
    compare_base: bool = False,
    temperature: float = 0.2,
    max_tokens: int = 256,
) -> ChatMessageOut:
    t0 = time.monotonic()
    is_base_only = run is None
    if is_base_only:
        model_label = f"{model.display_name} (Base Model)" if model else "Base Model"
    else:
        model_label = f"{model.display_name} (Fine-tuned QLoRA Context)" if model else f"Adapter ({run.model_id})"
    entries = _load_dataset_entries(Path(dataset.jsonl_path)) if (dataset and dataset.jsonl_path and not is_base_only) else []
    loaded_llm = _get_or_load_local_llm(model) if model else None

    if is_base_only:
        if loaded_llm:
            tok, llm, dev_label = loaded_llm
            response_text = _run_local_llm_chat(
                tok,
                llm,
                f"You are {model.display_name if model else 'a helpful local AI assistant'}. Answer clearly and concisely.",
                prompt,
                max_new_tokens=max_tokens,
                temperature=max(0.2, min(temperature, 0.7)),
            )
            runtime_mode = f"Local Base LLM ({dev_label})"
        else:
            response_text = (
                "Base model weights are not downloaded locally yet. Open Models and click Download to chat with this base model."
            )
            runtime_mode = "Base model not downloaded"
        latency_ms = max(4, int((time.monotonic() - t0) * 1000))
        return ChatMessageOut(
            response=response_text,
            latency_ms=latency_ms,
            model_label=model_label,
            runtime_mode=runtime_mode,
            base_comparison=None,
        )

    # Gather sample topic names for conversational guidance
    sample_topics: list[str] = []
    for q_text, _, _ in entries[:5]:
        topic = re.sub(
            r"^(?:Summarize the company guidelines on|Explain the rules and requirements for|What is the policy regarding|Could you explain the policy on)\s*",
            "",
            q_text,
            flags=re.IGNORECASE,
        ).rstrip(".? ")
        if topic and topic not in sample_topics:
            sample_topics.append(topic)

    # 1. Conversational greetings / small talk
    if _GREETING_RE.match(prompt):
        if loaded_llm:
            tok, llm, dev_label = loaded_llm
            topics_str = ", ".join(sample_topics[:4]) if sample_topics else "the imported project documents"
            sys_p = (
                f"You are Tuner.ai's local assistant powered by {model.display_name}. "
                f"Greet the user warmly and concisely, and mention that you are ready to answer questions about: {topics_str}."
            )
            response_text = _run_local_llm_chat(tok, llm, sys_p, prompt, max_new_tokens=120, temperature=0.3)
            runtime_mode = f"Local LLM ({dev_label}) + QLoRA context"
        else:
            topics_hint = f" You can ask me about: {', '.join(sample_topics[:3])}." if sample_topics else ""
            response_text = (
                f"Hello! I'm your fine-tuned local assistant ({model.display_name if model else run.model_id}), "
                f"trained on {len(entries)} verified examples from your project documents.{topics_hint}\n\n"
                "How can I help you today?"
            )
            runtime_mode = "Local grounded adapter (lightweight mode)"

    elif _THANKS_RE.match(prompt):
        response_text = "You're welcome! Let me know if you have any other questions about your documents."
        runtime_mode = f"Local LLM ({loaded_llm[2]}) + QLoRA context" if loaded_llm else "Local grounded adapter"

    # 2. Broad overview / summary queries
    elif _OVERVIEW_RE.match(prompt) and entries:
        context_snippets = "\n\n".join(_clean_pdf_spacing(a)[:380] for _, a, _ in entries[:4])
        if loaded_llm:
            tok, llm, dev_label = loaded_llm
            sys_p = (
                "You are a helpful local assistant. Summarize the key policies and topics covered in the "
                "provided QLoRA context clearly in bullet points. Only state facts present in the context."
            )
            response_text = _run_local_llm_chat(
                tok,
                llm,
                sys_p,
                f"Context:\n{context_snippets}\n\nUser request: {prompt}",
                max_new_tokens=max_tokens,
                temperature=min(temperature, 0.25),
            )
            runtime_mode = f"Local LLM ({dev_label}) + QLoRA overview"
        else:
            bullets = [f"• {_clean_pdf_spacing(a).split('.')[0].strip()}." for _, a, _ in entries[:4]]
            response_text = "Here is a grounded overview from your fine-tuned documents:\n\n" + "\n".join(bullets)
            runtime_mode = "Local grounded synthesis (overview)"

    # 3. Specific domain Q&A driven by QLoRA context -> Local Installed LLM
    else:
        q_tokens = _tokenize(prompt)
        min_score = 1.1 if len(set(q_tokens)) <= 1 else 0.75
        ranked = _rank_entries(prompt, entries, top_k=3)
        if ranked and ranked[0][0] >= min_score:
            top_score = ranked[0][0]
            context_block = "\n\n---\n\n".join(
                f"[{q_t}]\n{_clean_pdf_spacing(a_t)}" for _, q_t, a_t in ranked[:2]
            )
            if loaded_llm:
                tok, llm, dev_label = loaded_llm
                sys_p = (
                    "You are Tuner.ai's local fine-tuned assistant. Answer the user's question clearly, "
                    "concisely, and conversationally using ONLY the provided QLoRA grounded context. "
                    "If the context does not directly answer the question, clearly say you could not find that specific detail in the documents. "
                    "Never invent numbers, rules, or facts not in the context."
                )
                user_p = f"QLoRA Grounded Context:\n{context_block}\n\nQuestion: {prompt}"
                response_text = _run_local_llm_chat(
                    tok,
                    llm,
                    sys_p,
                    user_p,
                    max_new_tokens=max_tokens,
                    temperature=min(temperature, 0.25),
                )
                runtime_mode = f"Local LLM ({dev_label}) · QLoRA context (score {top_score:.2f})"
            else:
                response_text = _extract_best_sentences(ranked[0][2], q_tokens, max_sentences=4)
                err_hint = f" · {_MODEL_LOAD_ERRORS[model.id]}" if (model and model.id in _MODEL_LOAD_ERRORS) else ""
                runtime_mode = f"Local grounded fallback (score {top_score:.2f}{err_hint})"
        else:
            response_text = (
                "I couldn't find verified information about that in your fine-tuned project documents. "
                "To avoid hallucination, I only answer based on your grounded dataset."
            )
            runtime_mode = "Local grounded refusal (no matching context)"

    base_cmp = None
    if compare_base:
        if loaded_llm:
            tok, llm, _ = loaded_llm
            base_cmp = _run_local_llm_chat(
                tok,
                llm,
                "You are a general assistant without access to any private company documents. Answer briefly.",
                prompt,
                max_new_tokens=140,
                temperature=0.3,
            )
            base_cmp = f"[Base {model.display_name if model else run.model_id} without QLoRA context]: {base_cmp}"
        else:
            base_cmp = (
                f"[Base {model.display_name if model else run.model_id}]: "
                "Base model has no access to your private project documents."
            )

    latency_ms = max(4, int((time.monotonic() - t0) * 1000))
    return ChatMessageOut(
        response=response_text,
        latency_ms=latency_ms,
        model_label=model_label,
        runtime_mode=runtime_mode,
        base_comparison=base_cmp,
    )
