"""Fase 1 del RAG de Nexova: chunking semantico, embeddings e indexacion en Qdrant.

Responsabilidad unica: preparar los documentos fuente de `docs/company-knowledge-base/`,
generar embeddings con un modelo dedicado y poblar la coleccion `nexova_knowledge`
en Qdrant de forma idempotente (recreate + IDs deterministas uuid5).
"""
from __future__ import annotations

import os
import re
import uuid
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI
from qdrant_client import QdrantClient
from qdrant_client.models import Distance, PointStruct, VectorParams

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_KB_DIR = REPO_ROOT / "docs" / "company-knowledge-base"
COLLECTION_NAME = "nexova_knowledge"

DEFAULT_LLM_BASE_URL = "https://llm.4geeks.ai/v1"
DEFAULT_EMBEDDING_MODEL = "madrid-spain/openrouter/perplexity/pplx-embed-v1-0.6b"
DEFAULT_GENERATION_MODEL = "madrid-spain/openrouter/openai/gpt-6-luna"

SOURCE_FILE_MAP: dict[str, str] = {
    "nexova-service-lines.es.md": "service-lines",
    "nexova-pricing-model.es.md": "pricing-model",
    "nexova-hiring-process-sla.es.md": "hiring-process-sla",
    "nexova-objection-handling.es.md": "objection-handling",
}


def _load_env() -> None:
    load_dotenv(REPO_ROOT / ".env", override=False)
    load_dotenv(REPO_ROOT / "services" / "api" / ".env", override=False)


def get_llm_base_url() -> str:
    _load_env()
    raw = os.environ.get("LLM_BASE_URL", DEFAULT_LLM_BASE_URL).strip().rstrip("/")
    return raw if raw.endswith("/v1") else f"{raw}/v1"


def get_llm_api_key() -> str:
    _load_env()
    candidates = [
        os.environ.get("OPENAI_KEY", "").strip(),
        os.environ.get("OPENAI_API_KEY", "").strip(),
        os.environ.get("OPENROUTER_KEY", "").strip(),
    ]
    for key in candidates:
        if key.startswith("sk-"):
            return key
    for key in candidates:
        if key:
            return key
    raise RuntimeError("Falta OPENAI_KEY / OPENROUTER_KEY para conectar con el gateway LLM.")


def get_embedding_model() -> str:
    _load_env()
    return os.environ.get("RAG_EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL).strip() or DEFAULT_EMBEDDING_MODEL


def get_generation_model() -> str:
    _load_env()
    return os.environ.get("RAG_GENERATION_MODEL", DEFAULT_GENERATION_MODEL).strip() or DEFAULT_GENERATION_MODEL


def get_llm_client() -> OpenAI:
    return OpenAI(base_url=get_llm_base_url(), api_key=get_llm_api_key())


def get_qdrant_client() -> QdrantClient:
    _load_env()
    url = os.environ.get("QDRANT_URL", "http://127.0.0.1:6333").strip() or "http://127.0.0.1:6333"
    api_key = os.environ.get("QDRANT_API_KEY", "").strip() or None
    return QdrantClient(url=url, api_key=api_key)


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _make_point_id(source_document: str, chunk_index: int) -> str:
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"nexova:{source_document}:{chunk_index}"))


def _split_paragraphs(raw: str) -> list[str]:
    lines = [line.rstrip() for line in raw.replace("\r\n", "\n").splitlines()]
    blocks: list[str] = []
    current: list[str] = []
    for line in lines:
        if not line.strip():
            if current:
                blocks.append("\n".join(current).strip())
                current = []
        else:
            current.append(line)
    if current:
        blocks.append("\n".join(current).strip())
    return [b for b in blocks if not b.startswith("# ")]


def _chunk_service_lines(raw: str) -> list[tuple[str, str]]:
    blocks = _split_paragraphs(raw)
    closing_note = blocks[-1]
    service_blocks = [b for b in blocks if re.match(r"^\d+\.\s", b)]
    chunks: list[tuple[str, str]] = []
    for block in service_blocks:
        section = block.split(":", 1)[0].lstrip("0123456789. ").strip()
        text = f"Líneas de Servicio — {block}\n\n{closing_note}"
        chunks.append((section, text))
    return chunks


def _chunk_pricing_model(raw: str) -> list[tuple[str, str]]:
    blocks = _split_paragraphs(raw)
    chunks: list[tuple[str, str]] = []
    for block in blocks:
        first_line = block.splitlines()[0].rstrip(":").strip()
        chunks.append((first_line, f"Modelo de Tarifas — {block}"))
    return chunks


def _chunk_hiring_sla(raw: str) -> list[tuple[str, str]]:
    blocks = _split_paragraphs(raw)
    # Bloque 0 (encabezado) + Bloque 1 (lista de perfiles) + Bloque 2 (aviso promedios no contractuales)
    sla_times_text = f"SLA del Proceso de Contratación — {blocks[0]}\n{blocks[1]}\n\n{blocks[2]}"
    escalation_text = f"SLA del Proceso de Contratación — Escalamiento a las 4 semanas\n{blocks[3]}"
    geo_text = f"SLA del Proceso de Contratación — Excepción por ubicación geográfica\n{blocks[4]}"
    return [
        ("Tiempos promedio de entrega por tipo de búsqueda", sla_times_text),
        ("Regla de escalamiento a las 4 semanas", escalation_text),
        ("Excepción por requisitos geográficos restrictivos", geo_text),
    ]


def _chunk_objections(raw: str) -> list[tuple[str, str]]:
    blocks = _split_paragraphs(raw)
    chunks: list[tuple[str, str]] = []
    for block in blocks:
        question_line = block.splitlines()[0].strip().strip('"')
        chunks.append((f"Objeción: {question_line}", f"Manejo de Objeciones — {block}"))
    return chunks


_CHUNKERS = {
    "service-lines": _chunk_service_lines,
    "pricing-model": _chunk_pricing_model,
    "hiring-process-sla": _chunk_hiring_sla,
    "objection-handling": _chunk_objections,
}


def chunk_documents(kb_dir: Path = DEFAULT_KB_DIR) -> list[dict[str, Any]]:
    """Lee los documentos de `kb_dir` y genera chunks semanticos con metadatos de dominio."""
    all_chunks: list[dict[str, Any]] = []
    for filename, source_document in SOURCE_FILE_MAP.items():
        path = Path(kb_dir) / filename
        if not path.exists():
            raise FileNotFoundError(f"Falta documento fuente requerido: {path}")
        raw = path.read_text(encoding="utf-8")
        pairs = _CHUNKERS[source_document](raw)
        if len(pairs) < 3:
            raise ValueError(f"{filename} produjo menos de 3 chunks ({len(pairs)}).")
        for chunk_index, (section, text) in enumerate(pairs):
            all_chunks.append(
                {
                    "id": _make_point_id(source_document, chunk_index),
                    "payload": {
                        "company": "nexova",
                        "source_document": source_document,
                        "section": section,
                        "language": "es",
                        "chunk_index": chunk_index,
                        "text": text,
                    },
                }
            )
    return all_chunks


def embed(text: str, *, client: OpenAI | None = None) -> list[float]:
    """Convierte `text` en un vector usando el modelo de embeddings dedicado."""
    normalized = _normalize_text(text)
    if not normalized:
        raise ValueError("No se puede generar un embedding para texto vacio.")
    llm = client or get_llm_client()
    response = llm.embeddings.create(model=get_embedding_model(), input=normalized)
    return list(response.data[0].embedding)


def setup(
    *,
    qdrant_client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
    kb_dir: Path = DEFAULT_KB_DIR,
) -> dict[str, Any]:
    """Indexa de forma idempotente `docs/company-knowledge-base/` en Qdrant (`nexova_knowledge`)."""
    chunks = chunk_documents(kb_dir=kb_dir)
    emb_client = embedding_client or get_llm_client()
    vectors = [embed(c["payload"]["text"], client=emb_client) for c in chunks]
    vector_size = len(vectors[0])

    qdrant = qdrant_client or get_qdrant_client()
    if qdrant.collection_exists(COLLECTION_NAME):
        qdrant.delete_collection(COLLECTION_NAME)
    qdrant.create_collection(
        collection_name=COLLECTION_NAME,
        vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE),
    )

    points = [
        PointStruct(id=chunk["id"], vector=vector, payload=chunk["payload"])
        for chunk, vector in zip(chunks, vectors, strict=True)
    ]
    qdrant.upsert(collection_name=COLLECTION_NAME, points=points, wait=True)

    by_document: dict[str, int] = {}
    for chunk in chunks:
        src = chunk["payload"]["source_document"]
        by_document[src] = by_document.get(src, 0) + 1

    return {
        "collection": COLLECTION_NAME,
        "chunks_indexed": len(points),
        "vector_size": vector_size,
        "by_document": by_document,
    }
