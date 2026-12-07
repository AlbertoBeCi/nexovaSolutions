"""Pruebas unitarias del pipeline RAG (sin Qdrant ni LLM en vivo)."""
from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from data.pipelines.rag import INSUFFICIENT_CONTEXT_ANSWER, generate_answer, query, retrieve
from data.process.rag import COLLECTION_NAME, SOURCE_FILE_MAP, chunk_documents, setup

REPO_ROOT = Path(__file__).resolve().parents[2]


class InMemoryQdrantStub:
    """Stub en memoria del SDK de Qdrant (`collection_exists`, `create_collection`, `upsert`, `query_points`)."""

    def __init__(self, fixed_scores: list[float] | None = None) -> None:
        self.collections: dict[str, list] = {}
        self.fixed_scores = fixed_scores

    def collection_exists(self, collection_name: str) -> bool:
        return collection_name in self.collections

    def delete_collection(self, collection_name: str) -> None:
        self.collections.pop(collection_name, None)

    def create_collection(self, collection_name: str, **_kwargs) -> None:
        self.collections[collection_name] = []

    def upsert(self, collection_name: str, points: list, wait: bool = True) -> None:
        existing = {p.id: p for p in self.collections.get(collection_name, [])}
        for p in points:
            existing[p.id] = p
        self.collections[collection_name] = list(existing.values())

    def query_points(self, collection_name: str, query: list[float], limit: int = 5, with_payload: bool = True):
        pts = self.collections.get(collection_name, [])
        scores = self.fixed_scores if self.fixed_scores is not None else [0.92 - i * 0.05 for i in range(len(pts))]
        scored = [
            SimpleNamespace(id=p.id, score=scores[i] if i < len(scores) else 0.1, payload=p.payload if with_payload else None)
            for i, p in enumerate(pts[:limit])
        ]
        return SimpleNamespace(points=scored)


def _fake_embedding_client():
    class _Emb:
        def create(self, model: str, input: str):
            vec = [float((len(input) + i) % 10) / 10.0 for i in range(8)]
            return SimpleNamespace(data=[SimpleNamespace(embedding=vec)])

    return SimpleNamespace(embeddings=_Emb())


def _fake_llm_client(reply: str = "La tarifa estándar es del 22% con garantía de reemplazo de 6 meses."):
    class _ChatCompletions:
        def __init__(self):
            self.calls = []

        def create(self, **kwargs):
            self.calls.append(kwargs)
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=reply))])

    completions = _ChatCompletions()
    return SimpleNamespace(chat=SimpleNamespace(completions=completions)), completions


def test_chunk_documents_covers_all_four_sources_with_min_three_chunks_and_metadata():
    chunks = chunk_documents()
    counts: dict[str, int] = {}
    for chunk in chunks:
        payload = chunk["payload"]
        assert payload["company"] == "nexova"
        assert payload["language"] == "es"
        assert payload["source_document"] in set(SOURCE_FILE_MAP.values())
        assert payload["section"]
        assert payload["text"]
        assert isinstance(payload["chunk_index"], int)
        counts[payload["source_document"]] = counts.get(payload["source_document"], 0) + 1

    assert set(counts) == set(SOURCE_FILE_MAP.values())
    assert all(c >= 3 for c in counts.values())


def test_setup_is_idempotent_in_nexova_knowledge():
    qdrant = InMemoryQdrantStub()
    emb = _fake_embedding_client()

    first = setup(qdrant_client=qdrant, embedding_client=emb)
    second = setup(qdrant_client=qdrant, embedding_client=emb)

    assert first["collection"] == COLLECTION_NAME
    assert second["collection"] == COLLECTION_NAME
    assert first["chunks_indexed"] == second["chunks_indexed"]
    assert len(qdrant.collections[COLLECTION_NAME]) == first["chunks_indexed"]


def test_retrieve_filters_below_min_score_and_returns_payload_dicts():
    qdrant = InMemoryQdrantStub(fixed_scores=[0.88, 0.72, 0.15, 0.10, 0.05])
    emb = _fake_embedding_client()
    setup(qdrant_client=qdrant, embedding_client=emb)

    results = retrieve("¿Cuánto cuesta formación de 8 semanas?", k=5, min_score=0.50, client=qdrant, embedding_client=emb)

    assert len(results) == 2
    assert all(isinstance(item, dict) for item in results)
    assert all("source_document" in item and "section" in item and "text" in item for item in results)


def test_retrieve_returns_empty_list_when_nothing_exceeds_min_score():
    qdrant = InMemoryQdrantStub(fixed_scores=[0.12, 0.08, 0.05])
    emb = _fake_embedding_client()
    setup(qdrant_client=qdrant, embedding_client=emb)

    results = retrieve("pregunta fuera de dominio", k=3, min_score=0.50, client=qdrant, embedding_client=emb)

    assert results == []


def test_query_returns_generated_answer_not_raw_chunks(monkeypatch):
    fake_chunks = [
        {
            "source_document": "pricing-model",
            "section": "Formación corporativa",
            "text": "RAW_CHUNK_TEXT_SHOULD_NOT_BE_RETURNED_VERBATIM",
        }
    ]
    llm, completions = _fake_llm_client("Un programa de 8 semanas parte desde 6.200 USD para hasta 15 personas.")
    monkeypatch.setattr("data.pipelines.rag.retrieve", lambda *a, **kw: fake_chunks)

    answer = query("¿Cuánto cuesta un programa de formación de 8 semanas?", llm_client=llm)

    assert answer == "Un programa de 8 semanas parte desde 6.200 USD para hasta 15 personas."
    assert "RAW_CHUNK_TEXT_SHOULD_NOT_BE_RETURNED_VERBATIM" not in answer
    assert len(completions.calls) == 1


def test_query_with_empty_context_responds_honestly_without_inventing(monkeypatch):
    llm, completions = _fake_llm_client()
    monkeypatch.setattr("data.pipelines.rag.retrieve", lambda *a, **kw: [])

    answer = query("¿Cuál es el precio del servicio de contabilidad?", llm_client=llm)

    assert answer == INSUFFICIENT_CONTEXT_ANSWER
    assert len(completions.calls) == 0


def test_eval_queries_file_has_at_least_eight_questions_covering_all_docs():
    queries_path = REPO_ROOT / "data" / "eval" / "test-queries.json"
    items = json.loads(queries_path.read_text(encoding="utf-8"))
    assert len(items) >= 8
    covered = {item["expected_source_document"] for item in items}
    assert covered == set(SOURCE_FILE_MAP.values())
