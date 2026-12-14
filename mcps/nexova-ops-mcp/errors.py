"""Codigos de error diferenciados y envoltorios de respuesta para las tools MCP."""
from __future__ import annotations

from typing import Any

UNAUTHENTICATED = "UNAUTHENTICATED"
FORBIDDEN = "FORBIDDEN"
FORBIDDEN_READ_ONLY = "FORBIDDEN_READ_ONLY"
VALIDATION_ERROR = "VALIDATION_ERROR"
NOT_FOUND = "NOT_FOUND"
UPSTREAM_ERROR = "UPSTREAM_ERROR"


def tool_ok(data: Any) -> dict[str, Any]:
    """Devuelve una respuesta estructurada exitosa."""
    return {"ok": True, "data": data}


def tool_error(
    code: str,
    message: str,
    *,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Devuelve un error estructurado sin exponer stack traces ni secretos."""
    payload: dict[str, Any] = {
        "ok": False,
        "error": {
            "code": code,
            "message": message,
        },
    }
    if details:
        payload["error"]["details"] = details
    return payload
