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
    question: str
    is_valid_question: bool
    retrieved_chunks: list[dict[str, Any]]
    has_context: bool
    route: Literal["generate", "fallback", "invalid_question"]
    answer: str
    trace: Annotated[list[TraceStep], operator.add]
