"""Nodos de una sola responsabilidad y transiciones del grafo comercial."""
from __future__ import annotations

import time
from typing import Any, Callable, Literal

from openai import OpenAI
from qdrant_client import QdrantClient

from agents.sales_assistant.state import AgentState
from agents.sales_assistant.tracing import build_trace_step, extract_chunk_sources
from data.pipelines.rag import (
    DEFAULT_MIN_SCORE,
    INSUFFICIENT_CONTEXT_ANSWER,
    generate_answer,
    retrieve,
)

RetrieveFn = Callable[..., list[dict[str, Any]]]
GenerateFn = Callable[..., str]


def make_retrieve_node(
    retrieve_fn: RetrieveFn = retrieve,
    *,
    k: int = 5,
    min_score: float = DEFAULT_MIN_SCORE,
    client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo encargado unicamente de recuperar chunks relevantes del RAG."""

    def retrieve_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = retrieve_fn(
            state["question"],
            k=k,
            min_score=min_score,
            client=client,
            embedding_client=embedding_client,
        )
        has_context = len(chunks) > 0
        sources = extract_chunk_sources(chunks)
        step = build_trace_step(
            node="retrieve",
            started_perf=started,
            summary=f"Recuperados {len(chunks)} chunks con min_score={min_score}.",
            details={
                "k": k,
                "min_score": min_score,
                "chunk_count": len(chunks),
                "has_context": has_context,
                "sources": sources,
            },
        )
        return {
            "retrieved_chunks": chunks,
            "has_context": has_context,
            "trace": [step],
        }

    return retrieve_node


def route_after_retrieve(state: AgentState) -> Literal["generate", "fallback"]:
    """Decide la transicion tras `retrieve`: generar respuesta o responder sin contexto."""
    if state.get("has_context") and state.get("retrieved_chunks"):
        return "generate"
    return "fallback"


def make_generate_node(
    generate_fn: GenerateFn = generate_answer,
    *,
    llm_client: OpenAI | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo encargado unicamente de generar la respuesta usando el contexto."""

    def generate_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        answer = generate_fn(
            state["question"],
            chunks,
            llm_client=llm_client,
        )
        step = build_trace_step(
            node="generate",
            started_perf=started,
            summary=f"Respuesta generada a partir de {len(chunks)} chunks.",
            details={
                "route": "generate",
                "chunk_count": len(chunks),
                "answer_length": len(answer),
            },
        )
        return {
            "route": "generate",
            "answer": answer,
            "trace": [step],
        }

    return generate_node


def fallback_node(state: AgentState) -> dict[str, Any]:
    """Nodo determinista cuando ningun chunk supera `min_score`: evita llamar al LLM."""
    started = time.perf_counter()
    step = build_trace_step(
        node="fallback",
        started_perf=started,
        summary="Sin contexto suficiente por encima del umbral; devuelta respuesta segura.",
        details={
            "route": "fallback",
            "llm_called": False,
            "reason": "no_chunks_above_min_score",
        },
    )
    return {
        "route": "fallback",
        "answer": INSUFFICIENT_CONTEXT_ANSWER,
        "trace": [step],
    }
