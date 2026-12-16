"""Registro estructurado de invocaciones de tools MCP (sin tokens ni secretos)."""
from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger("nexova.mcp.audit")


def log_tool_invocation(
    *,
    tool: str,
    auth_info: Any | None,
    outcome: str,
    duration_ms: float,
    details: dict[str, Any] | None = None,
) -> None:
    """Registra cada llamada a una tool con su identidad OAuth, scopes y resultado."""
    subject = getattr(auth_info, "subject", None) or "anonymous"
    client_id = getattr(auth_info, "client_id", None) or "unknown"
    scopes = sorted(getattr(auth_info, "scopes", None) or [])
    extra = f" details={details}" if details else ""
    logger.info(
        "mcp_tool_invocation tool=%s client_id=%s subject=%s scopes=%s outcome=%s duration_ms=%.2f%s",
        tool,
        client_id,
        subject,
        ",".join(scopes) or "none",
        outcome,
        duration_ms,
        extra,
    )
