"""Definicion del estado tipado y pasos de traza del agente comercial."""
from __future__ import annotations

import operator
from typing import Annotated, Any, Literal, TypedDict


class TraceStep(TypedDict):
    """Registro estructurado de la ejecucion de un nodo del grafo."""

    node: str
    started_at: str
    duration_ms: float
    summary: str
    details: dict[str, Any]


class AgentState(TypedDict, total=False):
    """Estado compartido que fluye por el grafo LangGraph de Nexova."""

    run_id: str
    thread_id: str
    user_id: str
    question: str
    is_valid_question: bool
    intent: Literal["rag", "incidents_tool", "inventory_tool"]
    retrieved_chunks: list[dict[str, Any]]
    has_context: bool
    memory_context: list[dict[str, Any]]
    pending_memory_proposal: dict[str, Any] | None
    memory_decision: str
    continue_after_memory_decision: bool
    tool_name: str
    tool_args: dict[str, Any]
    tool_result: dict[str, Any]
    tool_ok: bool
    tool_error: str
    route: Literal[
        "generate",
        "fallback",
        "invalid_question",
        "tool_answer",
        "tool_error_recovery",
        "memory_decision",
    ]
    answer: str
    trace: Annotated[list[TraceStep], operator.add]
