"""Celery background tasks for heavy/long-running operations (Ticket #DEV-55)."""
from __future__ import annotations

import base64
import json
import logging
from datetime import datetime
from time import perf_counter
from typing import Any

from sqlmodel import Session

import store
from analysis import analyze_csv
from celery_app import (
    LAST_INCIDENTS_RESULT_KEY,
    MAX_TASK_ATTEMPTS,
    DLQTask,
    _get_redis_client,
    celery_app,
)
from inventory_database import get_database_url, get_engine
from telemetry_analysis import (
    auth_failure_rate,
    events_per_day,
    latency_by_route,
    request_error_rate,
)
from telemetry_capture import record_analysis

logger = logging.getLogger("nexova.tasks")

_in_memory_uploads: dict[str, bytes] = {}
_in_memory_task_owners: dict[str, dict[str, Any]] = {}
_in_memory_last_results: dict[int, dict[str, Any]] = {}


def register_task_owner(
    task_id: str,
    owner_id: int,
    required_role: str = "operator",
) -> None:
    """Persist ownership & required role for IDOR enforcement on GET /tasks/{task_id}."""
    meta = {"owner_id": int(owner_id), "required_role": required_role}
    _in_memory_task_owners[task_id] = meta
    client = _get_redis_client()
    if client is not None:
        try:
            client.setex(f"nexova:task_owner:{task_id}", 86400, json.dumps(meta))
        except Exception as exc:
            logger.warning("redis_task_owner_set_failed reason=%s", exc)


def get_task_owner(task_id: str) -> dict[str, Any] | None:
    """Retrieve task ownership metadata from Redis or local memory."""
    client = _get_redis_client()
    if client is not None:
        try:
            raw = client.get(f"nexova:task_owner:{task_id}")
            if raw:
                return json.loads(raw)
        except Exception:
            pass
    return _in_memory_task_owners.get(task_id)


def _persist_last_result_shared(
    summary: dict[str, Any],
    user_id: int | None = None,
) -> dict[str, Any]:
    """Store last analysis in user-scoped cache/Redis (avoiding cross-user leakage)."""
    store.set_last_result(summary)
    persisted = store.get_last_result() or summary
    if user_id is not None:
        _in_memory_last_results[int(user_id)] = persisted
    redis_key = (
        f"{LAST_INCIDENTS_RESULT_KEY}:{int(user_id)}"
        if user_id is not None
        else LAST_INCIDENTS_RESULT_KEY
    )
    client = _get_redis_client()
    if client is not None:
        try:
            client.set(redis_key, json.dumps(persisted, ensure_ascii=False))
        except Exception as exc:
            logger.warning("redis_last_result_set_failed reason=%s", exc)
    return persisted


def get_last_result_shared(user_id: int | None = None) -> dict[str, Any] | None:
    """Retrieve last analysis scoped to `user_id` when provided."""
    redis_key = (
        f"{LAST_INCIDENTS_RESULT_KEY}:{int(user_id)}"
        if user_id is not None
        else LAST_INCIDENTS_RESULT_KEY
    )
    client = _get_redis_client()
    if client is not None:
        try:
            raw = client.get(redis_key)
            if raw:
                return json.loads(raw)
        except Exception:
            pass
    if user_id is not None:
        return _in_memory_last_results.get(int(user_id))
    return store.get_last_result()


def store_upload_payload(upload_id: str, raw_bytes: bytes) -> None:
    """Store raw CSV bytes by reference (Redis or process memory) so queue stays lightweight."""
    client = _get_redis_client()
    if client is not None:
        try:
            client.setex(f"nexova:uploads:{upload_id}", 3600, base64.b64encode(raw_bytes).decode("ascii"))
            return
        except Exception:
            pass
    _in_memory_uploads[upload_id] = raw_bytes


def load_upload_payload(upload_id: str) -> bytes:
    """Load raw CSV bytes by reference from Redis or local fallback."""
    client = _get_redis_client()
    if client is not None:
        try:
            encoded = client.get(f"nexova:uploads:{upload_id}")
            if encoded:
                return base64.b64decode(encoded.encode("ascii"))
        except Exception:
            pass
    if upload_id in _in_memory_uploads:
        return _in_memory_uploads[upload_id]
    raise FileNotFoundError(f"No se encontro el payload para upload_id={upload_id}")


def evict_upload_payload(upload_id: str) -> None:
    """Free upload bytes after task completion or final failure."""
    _in_memory_uploads.pop(upload_id, None)
    client = _get_redis_client()
    if client is not None:
        try:
            client.delete(f"nexova:uploads:{upload_id}")
        except Exception:
            pass


@celery_app.task(
    bind=True,
    base=DLQTask,
    name="tasks.analyze_incidents_csv",
    max_retries=MAX_TASK_ATTEMPTS - 1,
)
def analyze_incidents_csv_task(
    self,
    upload_id: str,
    filename: str,
    user_id: int | None = None,
) -> dict[str, Any]:
    """Analyze a support-tickets CSV batch asynchronously using only its `upload_id` reference."""
    started_at = perf_counter()
    try:
        raw_bytes = load_upload_payload(upload_id)
        summary = analyze_csv(raw_bytes, filename)
        persisted = _persist_last_result_shared(summary, user_id=user_id)
        record_analysis(persisted, started_at)
        evict_upload_payload(upload_id)
        return persisted
    except Exception as exc:
        if self.request.retries < self.max_retries:
            backoff_seconds = 0 if celery_app.conf.task_always_eager else 2 ** (self.request.retries + 1)
            raise self.retry(exc=exc, countdown=backoff_seconds)
        evict_upload_payload(upload_id)
        raise


@celery_app.task(
    bind=True,
    base=DLQTask,
    name="tasks.generate_telemetry_report",
    max_retries=MAX_TASK_ATTEMPTS - 1,
)
def generate_telemetry_report_task(
    self,
    start_iso: str,
    end_iso: str,
) -> dict[str, Any]:
    """Generate the Pandas operational telemetry report asynchronously."""
    try:
        if not get_database_url():
            raise RuntimeError("El almacenamiento de telemetria no esta disponible.")
        start = datetime.fromisoformat(start_iso)
        end = datetime.fromisoformat(end_iso)
        with Session(get_engine()) as session:
            return {
                "period": {"from": start.isoformat(), "to": end.isoformat()},
                "metrics": {
                    "events_per_day": events_per_day(session, start, end),
                    "request_error_rate": request_error_rate(session, start, end),
                    "latency_by_route": latency_by_route(session, start, end),
                    "auth_failure_rate": auth_failure_rate(session, start, end),
                },
            }
    except Exception as exc:
        if self.request.retries < self.max_retries:
            backoff_seconds = 0 if celery_app.conf.task_always_eager else 2 ** (self.request.retries + 1)
            raise self.retry(exc=exc, countdown=backoff_seconds)
        raise
