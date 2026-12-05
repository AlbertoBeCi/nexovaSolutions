"""Telemetry collector: validates client events, blocks server-only KPI forgery."""
from __future__ import annotations

import logging
from collections.abc import Generator
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlmodel import Session

from inventory_database import get_database_url, get_engine
from rate_limit import enforce_rate_limit
from security import CurrentUser
from telemetry_core import pseudonymize_user, receive_events
from telemetry_schemas import SCHEMA_VERSION, TelemetryBatch, TelemetryEvent, TelemetryReceipt
from telemetry_storage import insert_telemetry_events

logger = logging.getLogger("telemetry")

router = APIRouter(prefix="/telemetry", tags=["telemetry"])

SERVER_ONLY_EVENT_TYPES = frozenset({
    "inbound_order_created",
    "outbound_order_created",
    "stock_threshold_triggered",
    "kit_cost_variance_detected",
    "login_succeeded",
    "login_failed",
    "session_rejected",
    "analysis_completed",
    "http_request",
})

SERVER_ONLY_PROPERTIES = frozenset({
    "authority",
    "environment",
    "unit_cost",
    "unit_cost_minor",
    "total_cost_minor",
})


def get_telemetry_session() -> Generator[Session | None, None, None]:
    """Yield a database session if SUPABASE_DATABASE_URL is set, else None."""
    db_url = get_database_url()
    if not db_url:
        yield None
        return
    with Session(get_engine()) as session:
        yield session


class _LooseBatch(BaseModel):
    """Accept events as raw dicts so we can validate each one individually (capped at 100)."""
    model_config = ConfigDict(extra="forbid")
    events: list[Any] = Field(max_length=100)


@router.post("/events", response_model=TelemetryReceipt)
def capture_events(
    request: Request,
    raw: _LooseBatch,
    session: Session | None = Depends(get_telemetry_session),
) -> TelemetryReceipt:
    """Validate client events individually, strip server-only tags, and bulk insert."""
    client_ip = request.client.host if request.client else "unknown"
    enforce_rate_limit(f"telemetry:{client_ip}", 120, 60)

    received = len(raw.events)
    rejected = 0
    valid_events: list[TelemetryEvent] = []

    for item in raw.events:
        try:
            validated = TelemetryEvent.model_validate(item)
            if validated.event_type in SERVER_ONLY_EVENT_TYPES:
                raise ValueError(f"event_type '{validated.event_type}' esta reservado al servidor")
            sanitized_props = {
                k: v for k, v in validated.properties.items() if k not in SERVER_ONLY_PROPERTIES
            }
            sanitized_props["authority"] = "client"
            validated = validated.model_copy(update={"properties": sanitized_props})
            valid_events.append(validated)
        except Exception as exc:
            event_type = item.get("event_type", "?") if isinstance(item, dict) else "?"
            logger.warning("telemetry_event_rejected event_type=%s reason=%s", event_type, exc)
            rejected += 1

    stored = 0
    if session is not None and valid_events:
        try:
            stored = insert_telemetry_events(session, valid_events)
            logger.info(
                "telemetry_batch_stored received=%d stored=%d rejected=%d",
                received,
                stored,
                rejected,
            )
        except Exception as exc:
            logger.error("telemetry_storage_error error_type=%s", type(exc).__name__)
            raise HTTPException(
                status_code=503,
                detail="El almacenamiento de telemetria no esta disponible.",
            ) from exc

    if session is None and valid_events:
        receive_events(TelemetryBatch(events=valid_events))

    return TelemetryReceipt(received=received, stored=stored, rejected=rejected)


class TelemetryContext(BaseModel):
    model_config = ConfigDict(serialize_by_alias=True)
    user_id: str = Field(alias="userId")
    key_version: str = Field(default="p1", alias="keyVersion")
    schema_version: str = Field(default=SCHEMA_VERSION, alias="schemaVersion")


@router.get("/context", response_model=TelemetryContext)
def read_context(current_user: CurrentUser) -> TelemetryContext:
    user_id = pseudonymize_user(current_user.uuid)
    if user_id is None:
        raise HTTPException(status_code=503, detail="La identidad de telemetria no esta configurada.")
    return TelemetryContext(userId=user_id)
