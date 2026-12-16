"""Clientes HTTP reales hacia incident-manager-api y inventory API (sin datos simulados)."""
from __future__ import annotations

from typing import Any

import httpx

from errors import (
    FORBIDDEN,
    NOT_FOUND,
    UNAUTHENTICATED,
    UPSTREAM_ERROR,
    VALIDATION_ERROR,
    tool_error,
    tool_ok,
)

STATUSES: tuple[str, ...] = ("open", "in_progress", "resolved", "discarded")
BRANCHES: tuple[str, ...] = ("central", "valencia_operations", "miami_office", "remote")
ORIGINS: tuple[str, ...] = ("customer", "branch", "internal")
CATEGORIES: tuple[str, ...] = (
    "technical_failure",
    "process_error",
    "client_complaint",
    "candidate_issue",
    "staff_issue",
    "sla_breach",
    "data_quality",
    "other",
)
OFFICES: tuple[str, ...] = ("Valencia", "Miami")


def _parse_json_safe(response: httpx.Response) -> tuple[Any, dict[str, Any] | None]:
    try:
        return response.json(), None
    except ValueError:
        return None, tool_error(
            UPSTREAM_ERROR,
            "El servicio backend devolvio una respuesta JSON no valida.",
            details={"status_code": response.status_code},
        )


def _map_http_error(response: httpx.Response, *, not_found_message: str) -> dict[str, Any]:
    body, _ = _parse_json_safe(response)
    detail_msg: str | None = None
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict) and err.get("message"):
            detail_msg = str(err["message"])
        elif body.get("detail"):
            detail_msg = str(body["detail"])

    if response.status_code == 404:
        return tool_error(NOT_FOUND, detail_msg or not_found_message, details={"status_code": 404})
    if response.status_code in (400, 422):
        return tool_error(
            VALIDATION_ERROR,
            detail_msg or "Los datos enviados no cumplen las reglas de validacion del backend.",
            details={"status_code": response.status_code},
        )
    if response.status_code == 401:
        return tool_error(
            UNAUTHENTICATED,
            detail_msg or "El servicio backend rechazo las credenciales (401).",
            details={"status_code": 401},
        )
    if response.status_code == 403:
        return tool_error(
            FORBIDDEN,
            detail_msg or "El servicio backend denego el permiso (403).",
            details={"status_code": 403},
        )
    return tool_error(
        UPSTREAM_ERROR,
        detail_msg or f"El servicio backend respondio con codigo {response.status_code}.",
        details={"status_code": response.status_code},
    )


class IncidentsBackendClient:
    """Cliente HTTP para `services/incident-manager-api` (/api/incidents)."""

    def __init__(
        self,
        *,
        base_url: str,
        auth_token: str | None = None,
        timeout: float = 5.0,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.auth_token = auth_token
        self.timeout = timeout
        self._injected_client = http_client

    def _headers(self) -> dict[str, str]:
        if not self.auth_token:
            return {}
        return {"Authorization": f"Bearer {self.auth_token}"}

    def _request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
        not_found_message: str = "No se encontro la incidencia solicitada.",
    ) -> dict[str, Any]:
        url = f"{self.base_url}{path}"
        own_client = self._injected_client is None
        client = self._injected_client if self._injected_client is not None else httpx.Client(timeout=self.timeout)
        try:
            response = client.request(
                method,
                url,
                params=params,
                json=json_body,
                headers=self._headers(),
            )
        except httpx.TimeoutException:
            return tool_error(
                UPSTREAM_ERROR,
                f"El gestor de incidencias supero el timeout de {self.timeout}s.",
                details={"error_type": "timeout"},
            )
        except httpx.RequestError:
            return tool_error(
                UPSTREAM_ERROR,
                "El servicio del gestor de incidencias no esta disponible en este momento.",
                details={"error_type": "unavailable"},
            )
        finally:
            if own_client:
                client.close()

        if response.status_code not in (200, 201):
            return _map_http_error(response, not_found_message=not_found_message)

        data, parse_err = _parse_json_safe(response)
        if parse_err is not None:
            return parse_err
        return tool_ok(data)

    def get_incident(self, incident_id: int) -> dict[str, Any]:
        return self._request(
            "GET",
            f"/api/incidents/{incident_id}",
            not_found_message=f"No existe una incidencia con id {incident_id}.",
        )

    def list_incidents(
        self,
        *,
        status: str | None = None,
        branch: str | None = None,
        category: str | None = None,
        origin: str | None = None,
        summary: bool = False,
    ) -> dict[str, Any]:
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
        if summary and not params:
            return self._request("GET", "/api/incidents/summary")
        return self._request("GET", "/api/incidents", params=params)

    def create_incident(
        self,
        *,
        title: str,
        description: str,
        category: str,
        origin: str,
        branch: str,
    ) -> dict[str, Any]:
        return self._request(
            "POST",
            "/api/incidents",
            json_body={
                "title": title,
                "description": description,
                "category": category,
                "origin": origin,
                "branch": branch,
            },
        )

    def update_incident_status(self, *, incident_id: int, status: str) -> dict[str, Any]:
        """Usa el endpoint real `PATCH /api/incidents/{id}/status`."""
        return self._request(
            "PATCH",
            f"/api/incidents/{incident_id}/status",
            json_body={"status": status},
            not_found_message=f"No existe una incidencia con id {incident_id}.",
        )


def _matches_product_query(item: dict[str, Any], product_query: str) -> bool:
    needle = product_query.strip().lower()
    if not needle:
        return True
    haystack = " ".join(
        str(item.get(field) or "")
        for field in ("name", "sku", "category", "office")
    ).lower()
    if needle in haystack:
        return True
    tokens = [tok for tok in needle.split() if len(tok) >= 3]
    return any(tok in haystack for tok in tokens)


class InventoryBackendClient:
    """Cliente HTTP de SOLO LECTURA para `services/api` (GET /inventory/products)."""

    def __init__(
        self,
        *,
        base_url: str,
        auth_token: str | None = None,
        timeout: float = 5.0,
        http_client: httpx.Client | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.auth_token = auth_token
        self.timeout = timeout
        self._injected_client = http_client

    def query_stock(
        self,
        *,
        product_query: str | None = None,
        office: str | None = None,
    ) -> dict[str, Any]:
        url = f"{self.base_url}/inventory/products"
        headers = {"Authorization": f"Bearer {self.auth_token}"} if self.auth_token else {}
        params = {"office": office} if office in OFFICES else {}

        own_client = self._injected_client is None
        client = self._injected_client if self._injected_client is not None else httpx.Client(timeout=self.timeout)
        try:
            response = client.get(url, params=params, headers=headers)
        except httpx.TimeoutException:
            return tool_error(
                UPSTREAM_ERROR,
                f"El servicio de inventario supero el timeout de {self.timeout}s.",
                details={"error_type": "timeout"},
            )
        except httpx.RequestError:
            return tool_error(
                UPSTREAM_ERROR,
                "El servicio de inventario no esta disponible en este momento.",
                details={"error_type": "unavailable"},
            )
        finally:
            if own_client:
                client.close()

        if response.status_code != 200:
            return _map_http_error(response, not_found_message="No se encontro el inventario.")

        items, parse_err = _parse_json_safe(response)
        if parse_err is not None:
            return parse_err
        if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
            return tool_error(
                UPSTREAM_ERROR,
                "El servicio de inventario devolvio un formato inesperado.",
                details={"status_code": 200},
            )

        matches = (
            [item for item in items if _matches_product_query(item, product_query)]
            if product_query and product_query.strip()
            else items
        )
        return tool_ok(
            {
                "matches": matches,
                "total_products": len(items),
                "query": product_query,
                "office": office,
            }
        )
