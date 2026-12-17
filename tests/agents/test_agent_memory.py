"""Pruebas unitarias e integradas de memoria, auto-evaluacion, confirmacion explicita y consolidacion."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agents.memory import (
    MemoryStore,
    classify_user_decision,
    contains_prohibited_memory_content,
    evaluate_memory_candidate,
)
from agents.sales_assistant.graph import build_sales_assistant_graph, run_agent


@pytest.mark.parametrize(
    ("text", "expected_category"),
    [
        (
            "En realidad los tickets de nómina para clientes de retail ahora se resuelven en 24 horas, no en 48 como decía el SLA anterior.",
            "escalation_procedure",
        ),
        (
            "Ese cliente de finanzas siempre pide que le confirmemos por email antes de cerrar un ticket, aunque el sistema permita cerrarlo directo.",
            "client_preference",
        ),
        (
            "Los tickets marcados como 'urgente' de clientes con contrato premium deben ir directo a un agente senior, no a la cola general — eso cambió este mes.",
            "escalation_procedure",
        ),
        (
            "Los tickets de facturación de clientes financieros suelen escalar directo a Tom Callahan, no al soporte de primer nivel.",
            "incident_pattern",
        ),
    ],
)
def test_positive_briefing_examples_generate_memory_proposals(text: str, expected_category: str):
    proposal = evaluate_memory_candidate(text)
    assert proposal is not None
    assert proposal.category == expected_category
    assert proposal.business_line == "support"


@pytest.mark.parametrize(
    "text",
    [
        "¿Cuántos tickets abiertos hay ahora mismo?",
        "Perfecto, gracias por la explicación.",
        "Resume este ticket en dos líneas para el reporte de Laura.",
    ],
)
def test_negative_briefing_examples_do_not_generate_proposals(text: str):
    assert evaluate_memory_candidate(text) is None


@pytest.mark.parametrize(
    "prohibited_text",
    [
        "Recuerda que el CV de María Pérez tiene nota 9 en la entrevista de candidato.",
        "El candidato Juan López pide un salario de 55.000 EUR en la negociación salarial activa.",
        "En realidad la banda salarial acordada con el candidato es de 62.000 USD.",
    ],
)
def test_prohibited_candidate_pii_and_salaries_are_blocked(prohibited_text: str):
    flagged, reason = contains_prohibited_memory_content(prohibited_text)
    assert flagged is True
    assert reason in {"prohibited_candidate_pii", "prohibited_headhunting_salary"}
    assert evaluate_memory_candidate(prohibited_text) is None


def test_explicit_decision_classification_and_audit_paths(tmp_path: Path):
    store = MemoryStore(tmp_path / "memory.db")
    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: [{"source_document": "hiring-process-sla", "section": "SLA", "chunk_index": 0, "text": "SLA"}],
        generate_fn=lambda q, ctx, **kw: "Anotado el cambio de procedimiento.",
        memory_store=store,
    )

    # 1. Propuesta generada -> NO se escribe en memories todavia
    turn1 = run_agent(
        "En realidad los tickets de nómina para clientes de retail ahora se resuelven en 24 horas, no en 48.",
        graph=graph,
        thread_id="thread-approve",
        user_id="roberto.diaz",
        persist=False,
    )
    assert turn1["pending_memory_proposal"] is not None
    assert "¿Quieres que recuerde esto para la próxima vez?" in turn1["answer"]
    assert store.list_memories() == []

    # 2. Aprobacion explicita -> consolida en memories + audita quien autorizo
    turn2 = run_agent(
        "Sí, guárdalo",
        graph=graph,
        thread_id="thread-approve",
        user_id="roberto.diaz",
        persist=False,
    )
    assert turn2["route"] == "memory_decision"
    assert turn2["memory_decision"] == "approved"
    memories = store.list_memories("support")
    assert len(memories) == 1
    assert "24 horas" in memories[0]["content"]
    assert memories[0]["approved_by"] == "roberto.diaz"

    # 3. Edicion explicita
    run_agent(
        "Ese cliente de finanzas siempre pide que le confirmemos por email antes de cerrar un ticket.",
        graph=graph,
        thread_id="thread-edit",
        user_id="laura.ceo",
        persist=False,
    )
    turn_edit = run_agent(
        "Sí, pero recuerda que solo aplica a clientes Enterprise de finanzas.",
        graph=graph,
        thread_id="thread-edit",
        user_id="laura.ceo",
        persist=False,
    )
    assert turn_edit["memory_decision"] == "edited"
    assert any("Enterprise" in m["content"] for m in store.list_memories("support"))

    # 4. Rechazo explicito -> NO guarda en memories, SI queda en auditoria
    before_count = len(store.list_memories())
    run_agent(
        "Los tickets urgentes de clientes premium siempre van a senior.",
        graph=graph,
        thread_id="thread-reject",
        user_id="soporte.1",
        persist=False,
    )
    turn_reject = run_agent(
        "No, descártalo",
        graph=graph,
        thread_id="thread-reject",
        user_id="soporte.1",
        persist=False,
    )
    assert turn_reject["memory_decision"] == "rejected"
    assert len(store.list_memories()) == before_count
    reject_audit = store.list_audit_log("thread-reject")
    assert len(reject_audit) == 1
    assert reject_audit[0]["decision"] == "rejected"
    assert reject_audit[0]["decided_by"] == "soporte.1"

    # 5. Ambiguedad / cambio de tema -> descarta por defecto y responde la nueva pregunta
    run_agent(
        "En realidad el SLA de soporte cambio a 12 horas.",
        graph=graph,
        thread_id="thread-ambig",
        user_id="soporte.2",
        persist=False,
    )
    turn_ambig = run_agent(
        "Por cierto, ¿cuál es la tarifa estándar?",
        graph=graph,
        thread_id="thread-ambig",
        user_id="soporte.2",
        persist=False,
    )
    assert turn_ambig["memory_decision"] == "discarded_ambiguous"
    assert turn_ambig["route"] == "generate"
    assert len(store.list_memories()) == before_count
    ambig_audit = store.list_audit_log("thread-ambig")
    assert ambig_audit[0]["decision"] == "discarded_ambiguous"


def test_memory_consolidation_deduplicates_and_enforces_limit(tmp_path: Path):
    store = MemoryStore(tmp_path / "curation.db", max_per_line=2)

    p1 = store.save_pending_proposal(
        thread_id="t1",
        proposal=evaluate_memory_candidate(
            "En realidad los tickets de nómina para clientes de retail ahora se resuelven en 48 horas."
        ),
        source_question="q1",
    )
    store.record_decision_and_consolidate(
        p1["id"],
        decision="approved",
        final_content=p1["proposed_content"],
        decided_by="admin",
        confidence=0.95,
    )

    # Actualizacion equivalente -> consolida in-place sin duplicar
    p2 = store.save_pending_proposal(
        thread_id="t2",
        proposal=evaluate_memory_candidate(
            "En realidad los tickets de nómina para clientes de retail ahora se resuelven en 24 horas."
        ),
        source_question="q2",
    )
    res2 = store.record_decision_and_consolidate(
        p2["id"],
        decision="approved",
        final_content=p2["proposed_content"],
        decided_by="admin",
        confidence=0.95,
    )
    assert res2["consolidated_action"] == "updated"
    assert len(store.list_memories("support")) == 1
    assert "24 horas" in store.list_memories("support")[0]["content"]

    # Insertar 2 memorias distintas mas con max_per_line=2 -> purga la mas antigua/menos usada
    for idx, msg in enumerate(
        [
            "Ese cliente de finanzas siempre pide que le confirmemos por email antes de cerrar.",
            "Los tickets de facturación suelen escalar directo a Tom Callahan.",
        ],
        start=3,
    ):
        prop = evaluate_memory_candidate(msg)
        saved = store.save_pending_proposal(thread_id=f"t{idx}", proposal=prop, source_question=msg)
        store.record_decision_and_consolidate(
            saved["id"],
            decision="approved",
            final_content=saved["proposed_content"],
            decided_by="admin",
            confidence=0.95,
        )

    assert len(store.list_memories("support")) == 2


def test_cross_session_memory_recall_injects_approved_knowledge(tmp_path: Path):
    store = MemoryStore(tmp_path / "recall.db")
    seen_contexts: list[list[dict]] = []

    def fake_generate(question: str, context: list[dict], **kw) -> str:
        seen_contexts.append(context)
        return "Respondido con memoria."

    graph = build_sales_assistant_graph(
        retrieve_fn=lambda q, **kw: [{"source_document": "service-lines", "section": "Soporte", "chunk_index": 0, "text": "Soporte"}],
        generate_fn=fake_generate,
        memory_store=store,
    )

    run_agent(
        "Los tickets de facturación suelen escalar directo a Tom Callahan.",
        graph=graph,
        thread_id="session-1",
        user_id="roberto",
        persist=False,
    )
    run_agent("Sí", graph=graph, thread_id="session-1", user_id="roberto", persist=False)

    # Nueva sesion (distinto thread_id) consulta por facturacion -> recupera la memoria aprobada
    seen_contexts.clear()
    res = run_agent(
        "¿A quién escalan los tickets de facturación?",
        graph=graph,
        thread_id="session-2",
        user_id="agente.nuevo",
        persist=False,
    )
    assert len(res["memory_context"]) == 1
    assert "Tom Callahan" in res["memory_context"][0]["content"]
    assert any("Tom Callahan" in blk["text"] for blk in seen_contexts[0])


def test_classify_user_decision_bilingual():
    assert classify_user_decision("Yes, save it", "Rule A").decision == "approved"
    assert classify_user_decision("No, discard", "Rule A").decision == "rejected"
    assert classify_user_decision("¿Qué hora es?", "Rule A").decision == "discarded_ambiguous"
