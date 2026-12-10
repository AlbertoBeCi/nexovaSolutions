"""Tests del endpoint POST /knowledge/query."""
from __future__ import annotations

import pytest


def test_knowledge_query_requires_authentication(anon_client):
    res = anon_client.post("/knowledge/query", json={"question": "¿Cuánto cuesta formación?"})
    assert res.status_code == 401


def test_knowledge_query_returns_only_generated_answer(user_client, monkeypatch):
    seen = []
    seen_tokens = []

    def fake_run_agent(question: str, **kwargs):
        seen.append(question)
        seen_tokens.append(kwargs.get("auth_token"))
        return {
            "run_id": "abc123def456",
            "route": "generate",
            "retrieved_chunks": [{"source_document": "pricing-model"}],
            "trace": [{"node": "retrieve"}, {"node": "generate"}],
            "answer": "El programa de formación de 8 semanas parte desde 6.200 USD para hasta 15 personas.",
        }

    monkeypatch.setattr("routes.knowledge.run_agent", fake_run_agent)
    expected_token = user_client.headers["Authorization"].split(" ", 1)[1]

    res = user_client.post(
        "/knowledge/query",
        json={"question": "  ¿Cuánto cuesta un programa de formación de 8 semanas?  "},
    )

    assert res.status_code == 200
    body = res.json()
    assert set(body) == {"answer"}
    assert "6.200 USD" in body["answer"]
    assert seen == ["¿Cuánto cuesta un programa de formación de 8 semanas?"]
    assert seen_tokens == [expected_token]


def test_knowledge_query_rejects_extra_fields_and_blank_question(user_client):
    assert (
        user_client.post("/knowledge/query", json={"question": "Hola", "extra": 1}).status_code
        == 422
    )
    assert user_client.post("/knowledge/query", json={"question": "   "}).status_code == 422


def test_knowledge_query_hides_internal_errors_when_agent_fails(user_client, monkeypatch):
    def failing_run_agent(question: str, **kwargs):
        raise RuntimeError("internal secret boom")

    monkeypatch.setattr("routes.knowledge.run_agent", failing_run_agent)

    res = user_client.post("/knowledge/query", json={"question": "¿Cuánto cuesta formación?"})

    assert res.status_code == 503
    body = res.json()
    assert "detail" in body
    assert "internal secret boom" not in body["detail"]
    assert "Traceback" not in body["detail"]
