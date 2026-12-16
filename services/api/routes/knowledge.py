"""Endpoint de consulta RAG sobre la base de conocimiento comercial (/knowledge/query)."""
from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from rate_limit import enforce_rate_limit
from security import CurrentUser

_REPO_ROOT = Path(__file__).resolve().parents[3]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from agents.sales_assistant.graph import run_agent  # noqa: E402

logger = logging.getLogger("knowledge")

router = APIRouter(prefix="/knowledge", tags=["knowledge"])


class KnowledgeQueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(..., min_length=2, max_length=1000)


class KnowledgeQueryResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str


_OPERATOR_ROLES = frozenset({"admin", "manager"})


def _resolve_mcp_token(current_user: CurrentUser) -> str | None:
    """Devuelve la credencial MCP configurada solo para operadores autorizados (nunca el JWT de sesion API)."""
    if getattr(current_user, "role", None) not in _OPERATOR_ROLES:
        return None
    return os.getenv("MCP_ACCESS_TOKEN", "").strip() or None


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
    """Delega en el grafo LangGraph `run_agent()` y devuelve solo la respuesta generada."""
    client_ip = request.client.host if request.client else "unknown"
    enforce_rate_limit(f"knowledge:{current_user.id}:{client_ip}", 30, 60)

    question = payload.question.strip()
    if len(question) < 2:
        raise HTTPException(status_code=422, detail="La pregunta no puede estar vacia.")

    mcp_token = _resolve_mcp_token(current_user)
    try:
        result = run_agent(question, auth_token=mcp_token)
    except Exception as exc:
        logger.exception("agent_query_failed error_type=%s", type(exc).__name__)
        raise HTTPException(
            status_code=503,
            detail="El asistente de conocimiento no esta disponible en este momento.",
        ) from exc

    logger.info(
        "knowledge_query_served run_id=%s route=%s steps=%d",
        result.get("run_id", "?"),
        result.get("route", "?"),
        len(result.get("trace") or []),
    )
    return KnowledgeQueryResponse(answer=result["answer"])
