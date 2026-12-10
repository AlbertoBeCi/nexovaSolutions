"""Tool HTTP real para consultar el gestor centralizado de incidencias (/api/incidents)."""
from __future__ import annotations

import os
from typing import Any, TypedDict

import httpx


class ToolResult(TypedDict, total=False):
    """Resultado estructurado devuelto por cualquier tool externa del agente."""

    ok: bool
    tool: str
    data: Any
    error_type: str
    error_message: str
    status_code: int | None


def get_incident_manager_url() -> str:
    """Devuelve la URL base configurada para el gestor de incidencias."""
    return os.getenv("INCIDENT_MANAGER_URL", "http://127.0.0.1:8001").rstrip("/")


def _build_auth_headers(auth_token: str | None) -> dict[str, str]:
    token = (auth_token or os.getenv("AGENT_SERVICE_AUTH_TOKEN", "")).strip()
    if not token:
        return {}
    return {"Authorization": f"Bearer {token}"}


def query_incidents(
    *,
    incident_id: int | None = None,
    status: str | None = None,
    branch: str | None = None,
    category: str | None = None,
    origin: str | None = None,
    summary: bool = False,
    auth_token: str | None = None,
    base_url: str | None = None,
    timeout: float = 5.0,
    client: httpx.Client | None = None,
) -> ToolResult:
    """Consulta en vivo `services/incident-manager-api` sin simular datos ni lanzar excepciones."""
    root = (base_url or get_incident_manager_url()).rstrip("/")
    headers = _build_auth_headers(auth_token)

    has_filters = any(v is not None for v in (status, branch, category, origin))
    if incident_id is not None:
        url = f"{root}/api/incidents/{incident_id}"
        params: dict[str, str] = {}
    elif summary and not has_filters:
        url = f"{root}/api/incidents/summary"
        params = {}
    else:
        url = f"{root}/api/incidents"
        params = {
            k: v
            for k, v in {
                "status": status,
                "branch": branch,
                "category": category,
                "origin": origin,
            }.items()
            if v is not None
        }

    own_client = client is None
    http = client if client is not None else httpx.Client(timeout=timeout)
    try:
        response = http.get(url, params=params, headers=headers)
    except httpx.TimeoutException:
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "timeout",
            "error_message": "El gestor de incidencias tardo demasiado en responder.",
            "status_code": None,
        }
    except httpx.RequestError:
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "unavailable",
            "error_message": "El servicio del gestor de incidencias no esta disponible en este momento.",
            "status_code": None,
        }
    finally:
        if own_client:
            http.close()

    if response.status_code == 404:
        not_found_msg = (
            f"No se encontro el ticket #{incident_id} en el gestor de incidencias."
            if incident_id is not None
            else "No se encontro el recurso solicitado en el gestor de incidencias."
        )
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "not_found",
            "error_message": not_found_msg,
            "status_code": 404,
        }
    if response.status_code in (401, 403):
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "auth_error",
            "error_message": "No tienes permisos o credenciales validas para consultar el gestor de incidencias.",
            "status_code": response.status_code,
        }
    if response.status_code >= 500:
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "service_error",
            "error_message": "El gestor de incidencias devolvio un error interno.",
            "status_code": response.status_code,
        }
    if response.status_code != 200:
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "http_error",
            "error_message": f"El gestor de incidencias respondio con codigo {response.status_code}.",
            "status_code": response.status_code,
        }

    try:
        data = response.json()
    except ValueError:
        return {
            "ok": False,
            "tool": "incidents_tool",
            "error_type": "invalid_response",
            "error_message": "El gestor de incidencias devolvio una respuesta no valida.",
            "status_code": 200,
        }

    return {
        "ok": True,
        "tool": "incidents_tool",
        "data": data,
        "status_code": 200,
    }
