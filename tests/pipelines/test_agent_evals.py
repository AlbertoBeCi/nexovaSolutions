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
        "classify_intent",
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
        "classify_intent",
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


def test_eval_5_autonomous_routing_to_incidents_tool(tmp_path: Path):
    """Eval 5: decide autonomamente consultar incidents_tool ante pregunta de ticket en vivo."""
    trace_file = tmp_path / "agent_traces.jsonl"
    seen_args = {}

    def fake_incidents(**kwargs):
        seen_args.update(kwargs)
        return {
            "ok": True,
            "tool": "incidents_tool",
            "status_code": 200,
            "data": {
                "id": 482,
                "title": "Fallo acceso VPN",
                "status": "in_progress",
                "branch": "Valencia",
                "category": "infraestructura",
            },
        }

    graph = build_sales_assistant_graph(
        incidents_fn=fake_incidents,
        tool_answer_fn=lambda q, name, res: f"El ticket #{res['data']['id']} ({res['data']['title']}) está En progreso.",
    )
    final_state = run_agent(
        "¿En qué estado está el ticket 482?",
        graph=graph,
        persist=True,
        trace_path=trace_file,
    )
    record = _read_last_trace(trace_file)

    assert seen_args.get("incident_id") == 482
    assert record["intent"] == "incidents_tool"
    assert record["tool_name"] == "incidents_tool"
    assert record["route"] == "tool_answer"
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "classify_intent",
        "incidents_tool",
        "generate_from_tool",
    ]
    assert "482" in final_state["answer"]
    assert "En progreso" in final_state["answer"]


def test_eval_6_autonomous_routing_to_inventory_tool(tmp_path: Path):
    """Eval 6: decide autonomamente consultar inventory_tool ante pregunta de stock."""
    trace_file = tmp_path / "agent_traces.jsonl"
    seen_args = {}

    def fake_inventory(**kwargs):
        seen_args.update(kwargs)
        return {
            "ok": True,
            "tool": "inventory_tool",
            "status_code": 200,
            "data": {
                "matches": [
                    {"name": "MacBook Pro 14", "sku": "MBP-14", "office": "Valencia", "current_stock": 6}
                ],
                "total_products": 1,
            },
        }

    graph = build_sales_assistant_graph(
        inventory_fn=fake_inventory,
        tool_answer_fn=lambda q, name, res: f"Hay {res['data']['matches'][0]['current_stock']} unidades en Valencia.",
    )
    final_state = run_agent(
        "¿Tenemos stock de MacBook en Valencia?",
        graph=graph,
        persist=True,
        trace_path=trace_file,
    )
    record = _read_last_trace(trace_file)

    assert seen_args.get("office") == "Valencia"
    assert record["intent"] == "inventory_tool"
    assert record["tool_name"] == "inventory_tool"
    assert record["route"] == "tool_answer"
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "classify_intent",
        "inventory_tool",
        "generate_from_tool",
    ]
    assert "6 unidades" in final_state["answer"]


def test_eval_7_explicit_tool_error_recovery_when_service_unavailable(tmp_path: Path):
    """Eval 7: si la tool falla o no hay servicio, enruta a tool_error_recovery sin romper."""
    trace_file = tmp_path / "agent_traces.jsonl"
    llm_calls = {"count": 0}

    def fail_if_called(*args, **kwargs):
        llm_calls["count"] += 1
        raise AssertionError("No debe llamarse al LLM en tool_error_recovery.")

    def down_incidents(**kwargs):
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "unavailable",
            "error_message": "El servicio del gestor de incidencias no esta disponible en este momento.",
            "status_code": None,
        }

    graph = build_sales_assistant_graph(
        incidents_fn=down_incidents,
        tool_answer_fn=fail_if_called,
    )
    final_state = run_agent(
        "¿En qué estado está el ticket 482?",
        graph=graph,
        persist=True,
        trace_path=trace_file,
    )
    record = _read_last_trace(trace_file)

    assert llm_calls["count"] == 0
    assert record["route"] == "tool_error_recovery"
    assert [step["node"] for step in record["trace"]] == [
        "receive_question",
        "classify_intent",
        "incidents_tool",
        "tool_error_recovery",
    ]
    assert record["trace"][-1]["details"]["llm_called"] is False
    assert "no esta disponible" in final_state["answer"]


def test_eval_8_auth_token_is_never_persisted_in_traces(tmp_path: Path):
    """Eval 8: el token de sesion viaja a la tool pero nunca se guarda en agent_traces.jsonl."""
    trace_file = tmp_path / "agent_traces.jsonl"
    captured = {}

    def fake_incidents(**kwargs):
        captured["auth_token"] = kwargs.get("auth_token")
        return {
            "ok": True,
            "tool": "incidents_tool",
            "status_code": 200,
            "data": {
                "id": 482,
                "title": "Ticket demo",
                "description": "Texto libre sensible que no debe llegar al LLM",
                "status": "open",
                "branch": "miami_office",
                "category": "technical_failure",
            },
        }

    seen_llm_data = {}

    def capture_tool_answer(q, name, res):
        seen_llm_data["data"] = res["data"]
        return "Ticket #482 Abierta."

    graph = build_sales_assistant_graph(
        incidents_fn=fake_incidents,
        tool_answer_fn=capture_tool_answer,
    )
    run_agent(
        "¿Estado del ticket 482?",
        graph=graph,
        thread_id="sec-thread-1",
        auth_token="super-secret-jwt-token",
        persist=True,
        trace_path=trace_file,
    )

    assert captured["auth_token"] == "super-secret-jwt-token"
    assert "description" not in seen_llm_data["data"]
    raw_trace = trace_file.read_text(encoding="utf-8")
    assert "super-secret-jwt-token" not in raw_trace
    assert "[redacted_operational_output]" in raw_trace
    checkpoints = get_agent_checkpoints(graph, "sec-thread-1")
    assert "super-secret-jwt-token" not in repr(checkpoints)


def test_eval_9_routing_edge_cases_and_thread_reuse(tmp_path: Path):
    """Eval 9: distingue politicas (RAG) de consultas vivas, filtra stopwords y limpia estado en thread reutilizado."""
    trace_file = tmp_path / "agent_traces.jsonl"
    seen_inv = {}

    def fake_inventory(**kwargs):
        seen_inv.update(kwargs)
        return {"ok": True, "tool": "inventory_tool", "status_code": 200, "data": {"matches": [], "total_products": 0}}

    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: [{"source_document": "hiring-process-sla", "section": "SLA", "chunk_index": 0, "text": "SLA"}],
        generate_fn=lambda q, ctx, **kw: "Respuesta RAG sobre SLA.",
        inventory_fn=fake_inventory,
        tool_answer_fn=lambda q, name, res: "Sin stock.",
    )

    # 1) Consulta generica de inventario: no pasa 'productos' como product_query
    run_agent("¿Qué productos hay en inventario en Miami?", graph=graph, thread_id="reuse-1", persist=True, trace_path=trace_file)
    assert seen_inv.get("office") == "Miami"
    assert "product_query" not in seen_inv

    # 2) Consulta de politica/SLA con palabra 'incidencias' va al RAG y limpia tool_name en el mismo thread_id
    rag_state = run_agent("¿Cuál es el SLA de incidencias?", graph=graph, thread_id="reuse-1", persist=True, trace_path=trace_file)
    assert rag_state["intent"] == "rag"
    assert rag_state["tool_name"] == ""
    assert rag_state["route"] == "generate"
