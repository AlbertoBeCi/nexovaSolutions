"""Construccion y ejecucion del grafo LangGraph para el asistente comercial."""
from __future__ import annotations

from pathlib import Path
from typing import Any
from uuid import uuid4

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from openai import OpenAI
from qdrant_client import QdrantClient

from agents.sales_assistant.nodes import (
    GenerateFn,
    RetrieveFn,
    fallback_node,
    invalid_question_node,
    make_generate_node,
    make_retrieve_node,
    receive_question_node,
    route_after_receive,
    route_after_retrieve,
)
from agents.sales_assistant.state import AgentState
from agents.sales_assistant.tracing import logger, persist_trace
from data.pipelines.rag import DEFAULT_MIN_SCORE, generate_answer, retrieve


def build_sales_assistant_graph(
    *,
    retrieve_fn: RetrieveFn | None = None,
    generate_fn: GenerateFn | None = None,
    k: int = 5,
    min_score: float = DEFAULT_MIN_SCORE,
    qdrant_client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
    llm_client: OpenAI | None = None,
    checkpointer: Any | None = None,
) -> Any:
    """Compila el `StateGraph` del asistente comercial con checkpointing y nodos desacoplados."""
    graph = StateGraph(AgentState)

    retrieve_node = make_retrieve_node(
        retrieve_fn or retrieve,
        k=k,
        min_score=min_score,
        client=qdrant_client,
        embedding_client=embedding_client,
    )
    generate_node = make_generate_node(
        generate_fn or generate_answer,
        llm_client=llm_client,
    )

    graph.add_node("receive_question", receive_question_node)
    graph.add_node("invalid_question", invalid_question_node)
    graph.add_node("retrieve", retrieve_node)
    graph.add_node("generate", generate_node)
    graph.add_node("fallback", fallback_node)

    graph.add_edge(START, "receive_question")
    graph.add_conditional_edges(
        "receive_question",
        route_after_receive,
        {
            "retrieve": "retrieve",
            "invalid_question": "invalid_question",
        },
    )
    graph.add_edge("invalid_question", END)
    graph.add_conditional_edges(
        "retrieve",
        route_after_retrieve,
        {
            "generate": "generate",
            "fallback": "fallback",
        },
    )
    graph.add_edge("generate", END)
    graph.add_edge("fallback", END)

    active_checkpointer = checkpointer if checkpointer is not None else MemorySaver()
    return graph.compile(checkpointer=active_checkpointer)


def get_agent_checkpoints(compiled_graph: Any, thread_id: str) -> list[Any]:
    """Devuelve el historial de checkpoints registrado para un `thread_id`."""
    config = {"configurable": {"thread_id": thread_id}}
    return list(compiled_graph.get_state_history(config))


def run_agent(
    question: str,
    *,
    graph: Any | None = None,
    thread_id: str | None = None,
    persist: bool = True,
    trace_path: Path | None = None,
    **graph_kwargs: Any,
) -> AgentState:
    """Ejecuta el grafo LangGraph con checkpointing, registra la traza y devuelve el estado final."""
    compiled = graph if graph is not None else build_sales_assistant_graph(**graph_kwargs)
    run_id = uuid4().hex[:12]
    effective_thread_id = thread_id or run_id

    initial_state: AgentState = {
        "run_id": run_id,
        "question": question,
        "is_valid_question": False,
        "retrieved_chunks": [],
        "has_context": False,
        "trace": [],
    }

    config = {"configurable": {"thread_id": effective_thread_id}}
    final_state: AgentState = compiled.invoke(initial_state, config=config)

    trace_steps = final_state.get("trace") or []
    logger.info(
        "agent_run_completed run_id=%s thread_id=%s route=%s chunks=%d steps=%d",
        run_id,
        effective_thread_id,
        final_state.get("route", "?"),
        len(final_state.get("retrieved_chunks") or []),
        len(trace_steps),
    )

    if persist:
        persist_trace(final_state, trace_path=trace_path)

    return final_state
