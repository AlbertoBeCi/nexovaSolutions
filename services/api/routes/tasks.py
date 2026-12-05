"""Task status and Dead Letter Queue (DLQ) endpoints (/tasks)."""
from __future__ import annotations

import logging
from typing import Any, Literal

from celery.result import AsyncResult
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict

from celery_app import celery_app, list_dlq_entries
from models import RoleEnum
from security import CurrentUser, ensure_self_or_admin, get_current_admin
from tasks import get_task_owner

logger = logging.getLogger("nexova.tasks")

router = APIRouter(prefix="/tasks", tags=["tasks"])

_CELERY_STATE_MAP: dict[str, Literal["pending", "started", "success", "failure"]] = {
    "PENDING": "pending",
    "RECEIVED": "pending",
    "STARTED": "started",
    "RETRY": "started",
    "SUCCESS": "success",
    "FAILURE": "failure",
    "REVOKED": "failure",
}


class TaskAcceptedResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_id: str
    status: Literal["pending", "started", "success", "failure"] = "pending"


class TaskStatusResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_id: str
    status: Literal["pending", "started", "success", "failure"]
    result: Any = None
    error: str | None = None
    dlq: bool = False


class DlqEntry(BaseModel):
    task_id: str
    task_name: str
    attempt: int
    error_message: str
    failed_at: str


@router.get(
    "/dlq",
    response_model=list[DlqEntry],
    summary="Lista las tareas fallidas en la Dead Letter Queue (DLQ)",
    dependencies=[Depends(get_current_admin)],
)
def read_dlq(limit: int = Query(default=100, ge=1, le=200)) -> list[dict[str, Any]]:
    """Return tasks that exhausted their 3 attempts and were routed to the DLQ (admin only)."""
    return list_dlq_entries(limit=limit)


@router.get(
    "/{task_id}",
    response_model=TaskStatusResponse,
    summary="Consulta el estado y resultado de una tarea asincrona",
)
def get_task_status(
    task_id: str,
    current_user: CurrentUser,
) -> TaskStatusResponse:
    """Return normalized status & result only to the task owner or authorized admin."""
    meta = get_task_owner(task_id)
    if meta is None:
        raise HTTPException(status_code=404, detail="Tarea no encontrada.")
    if meta.get("required_role") == "admin" and current_user.role != RoleEnum.ADMIN:
        raise HTTPException(status_code=403, detail="Requiere permisos de administrador.")
    ensure_self_or_admin(current_user, int(meta["owner_id"]))

    async_result = AsyncResult(task_id, app=celery_app)
    raw_state = (async_result.state or "PENDING").upper()
    normalized = _CELERY_STATE_MAP.get(raw_state, "pending")

    if normalized == "success":
        return TaskStatusResponse(
            task_id=task_id,
            status="success",
            result=async_result.result,
            error=None,
            dlq=False,
        )

    if normalized == "failure":
        dlq_ids = {entry.get("task_id") for entry in list_dlq_entries(limit=200)}
        logger.warning("celery_task_failed task_id=%s detail=%s", task_id, async_result.info)
        return TaskStatusResponse(
            task_id=task_id,
            status="failure",
            result=None,
            error="La tarea fallo durante su procesamiento.",
            dlq=task_id in dlq_ids,
        )

    return TaskStatusResponse(
        task_id=task_id,
        status=normalized,
        result=None,
        error=None,
        dlq=False,
    )
