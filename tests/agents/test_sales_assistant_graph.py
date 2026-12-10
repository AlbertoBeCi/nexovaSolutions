"""Pruebas unitarias para nodos, transiciones, grafo compilado y trazas de LangGraph."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agents.sales_assistant.graph import build_sales_assistant_graph, get_agent_checkpoints, run_agent
from agents.sales_assistant.nodes import (
    INVALID_QUESTION_ANSWER,
    fallback_node,
    invalid_question_node,
    make_generate_node,
    make_retrieve_node,
    receive_question_node,
    route_after_receive,
    route_after_retrieve,
)
from agents.sales_assistant.state import AgentState
from data.pipelines.rag import INSUFFICIENT_CONTEXT_ANSWER
from langgraph.graph import StateGraph


SAMPLE_CHUNKS = [
    {
        "company": "nexova",
        "source_document": "pricing-model",
        "section": "Formacion corporativa",
        "language": "es",
        "chunk_index": 2,
        "text": "Programa de 8 semanas desde 6.200 USD para hasta 15 participantes.",
    }
]


def test_retrieve_node_with_chunks():
    node = make_retrieve_node(lambda q, **kw: SAMPLE_CHUNKS, min_score=0.25)
    out = node({"question": "¿Cuánto cuesta formación?"})

    assert out["has_context"] is True
    assert out["retrieved_chunks"] == SAMPLE_CHUNKS
    assert len(out["trace"]) == 1
    assert out["trace"][0]["node"] == "retrieve"
    assert out["trace"][0]["details"]["chunk_count"] == 1
    assert out["trace"][0]["details"]["sources"][0]["source_document"] == "pricing-model"


def test_retrieve_node_without_chunks():
    node = make_retrieve_node(lambda q, **kw: [], min_score=0.25)
    out = node({"question": "Pregunta fuera de dominio"})

    assert out["has_context"] is False
    assert out["retrieved_chunks"] == []
    assert len(out["trace"]) == 1
    assert out["trace"][0]["node"] == "retrieve"
    assert out["trace"][0]["details"]["chunk_count"] == 0


def test_route_after_retrieve():
    assert route_after_retrieve({"has_context": True, "retrieved_chunks": SAMPLE_CHUNKS}) == "generate"
    assert route_after_retrieve({"has_context": False, "retrieved_chunks": []}) == "fallback"
    assert route_after_retrieve({"has_context": True, "retrieved_chunks": []}) == "fallback"


def test_generate_node_delegates_to_generate_fn():
    seen = {}

    def fake_generate(question, context, **kw):
        seen["question"] = question
        seen["context"] = context
        return "El programa de 8 semanas parte desde 6.200 USD."

    node = make_generate_node(fake_generate)
    out = node({"question": "¿Precio?", "retrieved_chunks": SAMPLE_CHUNKS})

    assert out["route"] == "generate"
    assert "6.200 USD" in out["answer"]
    assert seen["question"] == "¿Precio?"
    assert seen["context"] == SAMPLE_CHUNKS
    assert out["trace"][0]["node"] == "generate"


def test_fallback_node_returns_safe_constant_without_llm():
    out = fallback_node({"question": "Receta de paella"})

    assert out["route"] == "fallback"
    assert out["answer"] == INSUFFICIENT_CONTEXT_ANSWER
    assert out["trace"][0]["node"] == "fallback"
    assert out["trace"][0]["details"]["llm_called"] is False


def test_compiled_graph_generate_branch_reuses_rag_functions_once():
    calls = {"retrieve": 0, "generate": 0}

    def fake_retrieve(question, **kw):
        calls["retrieve"] += 1
        return SAMPLE_CHUNKS

    def fake_generate(question, context, **kw):
        calls["generate"] += 1
        return f"Respuesta basada en {len(context)} chunk(s)."

    graph = build_sales_assistant_graph(
        retrieve_fn=fake_retrieve,
        generate_fn=fake_generate,
    )
    final_state = run_agent(
        "¿Cuánto cuesta un programa de formación de 8 semanas?",
        graph=graph,
        persist=False,
    )

    assert calls == {"retrieve": 1, "generate": 1}
    assert final_state["route"] == "generate"
    assert final_state["has_context"] is True
    assert [step["node"] for step in final_state["trace"]] == [
        "receive_question",
        "classify_intent",
        "retrieve",
        "generate",
    ]
    assert "1 chunk(s)" in final_state["answer"]


def test_compiled_graph_fallback_branch_skips_llm():
    calls = {"retrieve": 0, "generate": 0}

    def fake_retrieve(question, **kw):
        calls["retrieve"] += 1
        return []

    def fake_generate(question, context, **kw):
        calls["generate"] += 1
        raise AssertionError("No debe llamarse al LLM cuando no hay contexto.")

    graph = build_sales_assistant_graph(
        retrieve_fn=fake_retrieve,
        generate_fn=fake_generate,
    )
    final_state = run_agent(
        "¿Cuál es la receta de la paella?",
        graph=graph,
        persist=False,
    )

    assert calls == {"retrieve": 1, "generate": 0}
    assert final_state["route"] == "fallback"
    assert final_state["has_context"] is False
    assert final_state["answer"] == INSUFFICIENT_CONTEXT_ANSWER
    assert [step["node"] for step in final_state["trace"]] == [
        "receive_question",
        "classify_intent",
        "retrieve",
        "fallback",
    ]


def test_run_agent_persists_jsonl_trace(tmp_path: Path):
    trace_file = tmp_path / "traces.jsonl"
    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: SAMPLE_CHUNKS,
        generate_fn=lambda q, ctx, **kw: "Desde 6.200 USD.",
    )

    final_state = run_agent(
        "¿Cuánto cuesta el programa?",
        graph=graph,
        persist=True,
        trace_path=trace_file,
    )

    assert trace_file.exists()
    lines = trace_file.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) == 1
    record = json.loads(lines[0])
    assert record["run_id"] == final_state["run_id"]
    assert record["route"] == "generate"
    assert record["chunk_count"] == 1
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "classify_intent",
        "retrieve",
        "generate",
    ]


def test_receive_question_and_invalid_question_branch_skips_retrieve_and_llm():
    calls = {"retrieve": 0, "generate": 0}

    def fake_retrieve(question, **kw):
        calls["retrieve"] += 1
        return SAMPLE_CHUNKS

    def fake_generate(question, context, **kw):
        calls["generate"] += 1
        return "No deberia llamarse."

    assert receive_question_node({"question": "   "})["is_valid_question"] is False
    assert route_after_receive({"is_valid_question": False}) == "invalid_question"
    assert invalid_question_node({"question": ""})["route"] == "invalid_question"

    graph = build_sales_assistant_graph(
        retrieve_fn=fake_retrieve,
        generate_fn=fake_generate,
    )
    final_state = run_agent("   ", graph=graph, persist=False)

    assert calls == {"retrieve": 0, "generate": 0}
    assert final_state["route"] == "invalid_question"
    assert final_state["answer"] == INVALID_QUESTION_ANSWER
    assert [step["node"] for step in final_state["trace"]] == [
        "receive_question",
        "invalid_question",
    ]


def test_checkpointing_records_inspectable_state_history():
    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: SAMPLE_CHUNKS,
        generate_fn=lambda q, ctx, **kw: "Desde 6.200 USD.",
    )
    run_agent("¿Cuánto cuesta el programa?", graph=graph, thread_id="chk-1", persist=False)

    checkpoints = get_agent_checkpoints(graph, "chk-1")
    latest = graph.get_state({"configurable": {"thread_id": "chk-1"}})

    assert len(checkpoints) >= 3
    assert latest.values["route"] == "generate"
    assert latest.values["answer"] == "Desde 6.200 USD."


def test_graph_compilation_fails_on_structural_error():
    broken = StateGraph(AgentState)
    broken.add_node("retrieve", lambda s: {})
    with pytest.raises(ValueError):
        broken.compile()
