"""Construccion y ejecucion del grafo LangGraph para el asistente comercial y operativo."""
from __future__ import annotations

from pathlib import Path
from typing import Any
from uuid import uuid4

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from openai import OpenAI
from qdrant_client import QdrantClient

from agents.memory.store import MemoryStore
from agents.sales_assistant.nodes import (
    ClassifierFn,
    GenerateFn,
    RetrieveFn,
    ToolAnswerFn,
    ToolFn,
    fallback_node,
    invalid_question_node,
    make_classify_intent_node,
    make_generate_from_tool_node,
    make_generate_node,
    make_incidents_tool_node,
    make_inventory_tool_node,
    make_memory_decision_node,
    make_retrieve_node,
    make_self_evaluate_memory_node,
    receive_question_node,
    reset_invocation_auth_token,
    route_after_classify,
    route_after_memory_decision,
    route_after_receive,
    route_after_retrieve,
    route_after_tool,
    set_invocation_auth_token,
    tool_error_recovery_node,
)
from agents.sales_assistant.state import AgentState
from agents.sales_assistant.tracing import logger, persist_trace
from agents.tools.mcp_client import query_incidents_via_mcp, query_inventory_via_mcp
from data.pipelines.rag import DEFAULT_MIN_SCORE, generate_answer, retrieve


def build_sales_assistant_graph(
    *,
    retrieve_fn: RetrieveFn | None = None,
    generate_fn: GenerateFn | None = None,
    classifier_fn: ClassifierFn | None = None,
    incidents_fn: ToolFn | None = None,
    inventory_fn: ToolFn | None = None,
    tool_answer_fn: ToolAnswerFn | None = None,
    k: int = 5,
    min_score: float = DEFAULT_MIN_SCORE,
    qdrant_client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
    llm_client: OpenAI | None = None,
    auth_token: str | None = None,
    incidents_base_url: str | None = None,
    inventory_base_url: str | None = None,
    mcp_client_factory: Any | None = None,
    memory_store: MemoryStore | None = None,
    checkpointer: Any | None = None,
) -> Any:
    """Compila el `StateGraph` con RAG, tools MCP y ciclo opcional de memoria."""
    graph = StateGraph(AgentState)

    graph.add_node("receive_question", receive_question_node)
    graph.add_node("invalid_question", invalid_question_node)
    graph.add_node("classify_intent", make_classify_intent_node(classifier_fn))
    graph.add_node(
        "retrieve",
        make_retrieve_node(
            retrieve_fn or retrieve,
            k=k,
            min_score=min_score,
            client=qdrant_client,
            embedding_client=embedding_client,
        ),
    )
    graph.add_node(
        "generate",
        make_generate_node(
            generate_fn or generate_answer,
            llm_client=llm_client,
            memory_store=memory_store,
        ),
    )
    graph.add_node("fallback", fallback_node)
    graph.add_node(
        "incidents_tool",
        make_incidents_tool_node(
            incidents_fn or query_incidents_via_mcp,
            auth_token=auth_token,
            base_url=incidents_base_url,
            mcp_client_factory=mcp_client_factory,
        ),
    )
    graph.add_node(
        "inventory_tool",
        make_inventory_tool_node(
            inventory_fn or query_inventory_via_mcp,
            auth_token=auth_token,
            base_url=inventory_base_url,
            mcp_client_factory=mcp_client_factory,
        ),
    )
    graph.add_node(
        "generate_from_tool",
        make_generate_from_tool_node(
            tool_answer_fn,
            llm_client=llm_client,
            memory_store=memory_store,
        ),
    )
    graph.add_node("tool_error_recovery", tool_error_recovery_node)

    graph.add_edge(START, "receive_question")
    if memory_store is not None:
        graph.add_node("handle_memory_decision", make_memory_decision_node(memory_store))
        graph.add_node("self_evaluate_memory", make_self_evaluate_memory_node(memory_store))
        graph.add_conditional_edges(
            "receive_question",
            lambda s: route_after_receive(s, has_memory=True),
            {
                "handle_memory_decision": "handle_memory_decision",
                "invalid_question": "invalid_question",
            },
        )
        graph.add_conditional_edges(
            "handle_memory_decision",
            route_after_memory_decision,
            {
                "classify_intent": "classify_intent",
                "end_memory_decision": END,
            },
        )
    else:
        graph.add_conditional_edges(
            "receive_question",
            route_after_receive,
            {
                "classify_intent": "classify_intent",
                "invalid_question": "invalid_question",
            },
        )
    graph.add_edge("invalid_question", END)

    graph.add_conditional_edges(
        "classify_intent",
        route_after_classify,
        {
            "retrieve": "retrieve",
            "incidents_tool": "incidents_tool",
            "inventory_tool": "inventory_tool",
        },
    )

    graph.add_conditional_edges(
        "retrieve",
        route_after_retrieve,
        {
            "generate": "generate",
            "fallback": "fallback",
        },
    )
    if memory_store is not None:
        graph.add_edge("generate", "self_evaluate_memory")
        graph.add_edge("fallback", "self_evaluate_memory")
        graph.add_edge("generate_from_tool", "self_evaluate_memory")
        graph.add_edge("tool_error_recovery", "self_evaluate_memory")
        graph.add_edge("self_evaluate_memory", END)
    else:
        graph.add_edge("generate", END)
        graph.add_edge("fallback", END)
        graph.add_edge("generate_from_tool", END)
        graph.add_edge("tool_error_recovery", END)

    graph.add_conditional_edges(
        "incidents_tool",
        route_after_tool,
        {
            "generate_from_tool": "generate_from_tool",
            "tool_error_recovery": "tool_error_recovery",
        },
    )
    graph.add_conditional_edges(
        "inventory_tool",
        route_after_tool,
        {
            "generate_from_tool": "generate_from_tool",
            "tool_error_recovery": "tool_error_recovery",
        },
    )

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
    user_id: str | None = None,
    auth_token: str | None = None,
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
        "thread_id": effective_thread_id,
        "user_id": user_id or "anonymous",
        "question": question,
        "is_valid_question": False,
        "retrieved_chunks": [],
        "has_context": False,
        "memory_context": [],
        "pending_memory_proposal": None,
        "memory_decision": "",
        "continue_after_memory_decision": True,
        "tool_name": "",
        "tool_args": {},
        "tool_result": {},
        "tool_ok": False,
        "tool_error": "",
        "trace": [],
    }

    ctx_token = set_invocation_auth_token(auth_token)
    try:
        final_state: AgentState = compiled.invoke(
            initial_state,
            config={"configurable": {"thread_id": effective_thread_id}},
        )
    finally:
        reset_invocation_auth_token(ctx_token)

    trace_steps = final_state.get("trace") or []
    logger.info(
        "agent_run_completed run_id=%s thread_id=%s intent=%s route=%s chunks=%d steps=%d",
        run_id,
        effective_thread_id,
        final_state.get("intent", "?"),
        final_state.get("route", "?"),
        len(final_state.get("retrieved_chunks") or []),
        len(trace_steps),
    )

    if persist:
        persist_trace(final_state, trace_path=trace_path)

    return final_state
