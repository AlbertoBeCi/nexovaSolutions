"""Utilidades de trazabilidad por corrida para el agente LangGraph."""
from __future__ import annotations

import json
import logging
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from agents.sales_assistant.state import AgentState, TraceStep

logger = logging.getLogger("nexova.agent.trace")

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_TRACE_PATH = REPO_ROOT / "data" / "eval" / "agent_traces.jsonl"


def build_trace_step(
    node: str,
    started_perf: float,
    summary: str,
    details: dict[str, Any] | None = None,
) -> TraceStep:
    """Construye un `TraceStep` con marca temporal UTC y duracion en milisegundos."""
    duration_ms = round((time.perf_counter() - started_perf) * 1000.0, 2)
    return {
        "node": node,
        "started_at": datetime.now(timezone.utc).isoformat(),
        "duration_ms": duration_ms,
        "summary": summary,
        "details": details or {},
    }


def extract_chunk_sources(chunks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Extrae metadatos resumidos de los chunks recuperados sin volcar texto completo."""
    sources: list[dict[str, Any]] = []
    for chunk in chunks:
        item: dict[str, Any] = {
            "source_document": chunk.get("source_document", "desconocido"),
            "section": chunk.get("section", "general"),
            "chunk_index": chunk.get("chunk_index"),
        }
        if "score" in chunk:
            item["score"] = chunk["score"]
        sources.append(item)
    return sources


def resolve_trace_path(trace_path: Path | None = None) -> Path:
    """Resuelve la ruta del archivo JSONL de trazas."""
    if trace_path is not None:
        return Path(trace_path)
    env_path = os.getenv("AGENT_TRACE_PATH", "").strip()
    if env_path:
        return Path(env_path)
    return DEFAULT_TRACE_PATH


def persist_trace(
    state: AgentState,
    trace_path: Path | None = None,
) -> Path | None:
    """Persiste una linea JSON con la traza completa de la corrida en `agent_traces.jsonl`."""
    target = resolve_trace_path(trace_path)
    chunks = state.get("retrieved_chunks") or []
    answer = state.get("answer") or ""
    route = state.get("route", "")
    answer_preview = (
        "[redacted_operational_output]"
        if route == "tool_answer"
        else answer[:160]
    )
    record = {
        "run_id": state.get("run_id", ""),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "question": state.get("question", ""),
        "intent": state.get("intent", ""),
        "tool_name": state.get("tool_name", ""),
        "route": route,
        "has_context": bool(state.get("has_context", False)),
        "chunk_count": len(chunks),
        "sources": extract_chunk_sources(chunks),
        "answer_preview": answer_preview,
        "trace": state.get("trace") or [],
    }
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")
        return target
    except OSError as exc:
        logger.warning("agent_trace_persist_failed path=%s error=%s", target, exc)
        return None
