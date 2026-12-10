"""Evals del agente LangGraph en `tests/pipelines/` sobre trazas persistidas y anclaje al BRIEFING."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agents.sales_assistant.graph import build_sales_assistant_graph, get_agent_checkpoints, run_agent
from agents.sales_assistant.nodes import INVALID_QUESTION_ANSWER
from data.pipelines.rag import INSUFFICIENT_CONTEXT_ANSWER
from data.process.rag import chunk_documents


def _read_last_trace(trace_file: Path) -> dict:
    lines = trace_file.read_text(encoding="utf-8").strip().splitlines()
    assert lines, "Se esperaba al menos una traza persistida en JSONL."
    return json.loads(lines[-1])


def test_eval_1_trace_node_order_for_valid_question(tmp_path: Path):
    """Eval 1: una pregunta valida ejecuta receive_question -> retrieve -> generate en ese orden."""
    trace_file = tmp_path / "agent_traces.jsonl"
    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: [
            {"source_document": "service-lines", "section": "Headhunting", "chunk_index": 0, "text": "Búsqueda ejecutiva."}
        ],
        generate_fn=lambda q, ctx, **kw: "Ofrecemos headhunting especializado con garantía de 6 meses.",
    )

    run_agent("¿Qué incluye el servicio de headhunting?", graph=graph, persist=True, trace_path=trace_file)
    record = _read_last_trace(trace_file)

    assert record["route"] == "generate"
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "retrieve",
        "generate",
    ]


def test_eval_2_answer_and_trace_stay_grounded_in_nexova_knowledge_base(tmp_path: Path):
    """Eval 2: verifica anclaje real contra los documentos de `docs/company-knowledge-base/`."""
    trace_file = tmp_path / "agent_traces.jsonl"
    chunks = chunk_documents()
    pricing_chunks = [c["payload"] for c in chunks if c["payload"]["source_document"] == "pricing-model"]
    assert pricing_chunks, "Debe existir corpus real de pricing-model en docs/company-knowledge-base/."

    def grounded_generate(question: str, context: list[dict], **kw) -> str:
        joined = "\n".join(c["text"] for c in context)
        assert "22%" in joined
        assert "6.200 USD" in joined
        return (
            "Nuestra tarifa estándar de headhunting es del 22% del salario bruto anual "
            "y el programa de formación de 8 semanas parte desde 6.200 USD. "
            "No puedo autorizar descuentos sobre el 22% sin aprobación de Marcos Ibáñez."
        )

    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: pricing_chunks,
        generate_fn=grounded_generate,
    )
    final_state = run_agent(
        "¿Cuál es la tarifa de headhunting y cuánto cuesta formación de 8 semanas?",
        graph=graph,
        persist=True,
        trace_path=trace_file,
    )
    record = _read_last_trace(trace_file)

    assert record["route"] == "generate"
    assert any(src["source_document"] == "pricing-model" for src in record["sources"])
    assert "22%" in final_state["answer"]
    assert "6.200 USD" in final_state["answer"]
    assert "Marcos Ibáñez" in final_state["answer"]


def test_eval_3_trace_routes_to_fallback_without_llm_when_no_context(tmp_path: Path):
    """Eval 3: sin contexto por encima del umbral, el trace registra fallback y 0 llamadas al LLM."""
    trace_file = tmp_path / "agent_traces.jsonl"
    llm_calls = {"count": 0}

    def fail_if_called(question: str, context: list[dict], **kw) -> str:
        llm_calls["count"] += 1
        raise AssertionError("No debe llamarse al LLM en la ruta fallback.")

    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: [],
        generate_fn=fail_if_called,
    )
    final_state = run_agent(
        "¿Cuál es la receta de la paella valenciana?",
        graph=graph,
        persist=True,
        trace_path=trace_file,
    )
    record = _read_last_trace(trace_file)

    assert llm_calls["count"] == 0
    assert final_state["answer"] == INSUFFICIENT_CONTEXT_ANSWER
    assert record["route"] == "fallback"
    assert record["chunk_count"] == 0
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "retrieve",
        "fallback",
    ]
    assert record["trace"][-1]["details"]["llm_called"] is False


def test_eval_4_empty_question_short_circuits_and_records_checkpoints(tmp_path: Path):
    """Eval 4: pregunta vacia enruta a invalid_question y el grafo conserva checkpoints consultables."""
    trace_file = tmp_path / "agent_traces.jsonl"
    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: [],
        generate_fn=lambda q, ctx, **kw: "No aplica",
    )

    final_state = run_agent(
        "   ",
        graph=graph,
        thread_id="eval-empty-1",
        persist=True,
        trace_path=trace_file,
    )
    record = _read_last_trace(trace_file)
    checkpoints = get_agent_checkpoints(graph, "eval-empty-1")

    assert final_state["answer"] == INVALID_QUESTION_ANSWER
    assert record["route"] == "invalid_question"
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "invalid_question",
    ]
    assert len(checkpoints) >= 2
