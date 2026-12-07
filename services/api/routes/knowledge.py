"""Endpoint de consulta RAG sobre la base de conocimiento comercial (/knowledge/query)."""
from __future__ import annotations

import logging
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from rate_limit import enforce_rate_limit
from security import CurrentUser

_REPO_ROOT = Path(__file__).resolve().parents[3]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from data.pipelines.rag import query as rag_query  # noqa: E402

logger = logging.getLogger("knowledge")

router = APIRouter(prefix="/knowledge", tags=["knowledge"])


class KnowledgeQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(..., min_length=2, max_length=1000)


class KnowledgeQueryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str


@router.post(
    "/query",
    response_model=KnowledgeQueryResponse,
    summary="Consulta la base de conocimiento comercial de Nexova (RAG)",
)
def query_knowledge_base(
    request: Request,
    payload: KnowledgeQueryRequest,
    current_user: CurrentUser,
) -> KnowledgeQueryResponse:
    """Delega en `data/pipelines/rag.py:query()` y devuelve solo la respuesta generada."""
    client_ip = request.client.host if request.client else "unknown"
    enforce_rate_limit(f"knowledge:{current_user.id}:{client_ip}", 30, 60)

    question = payload.question.strip()
    if len(question) < 2:
        raise HTTPException(status_code=422, detail="La pregunta no puede estar vacia.")

    try:
        answer = rag_query(question)
    except Exception as exc:
        logger.exception("rag_query_failed error_type=%s", type(exc).__name__)
        raise HTTPException(
            status_code=503,
            detail="El asistente de conocimiento no esta disponible en este momento.",
        ) from exc

    return KnowledgeQueryResponse(answer=answer)
