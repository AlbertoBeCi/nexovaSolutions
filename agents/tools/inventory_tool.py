"""Tool HTTP real para consultar el stock de inventario en vivo (/inventory/products)."""
from __future__ import annotations

import os
from typing import Any

import httpx

from agents.tools.incidents_tool import ToolResult, _build_auth_headers


def get_inventory_api_url() -> str:
    """Devuelve la URL base configurada para la API de inventario."""
    return os.getenv("INVENTORY_API_URL", "http://127.0.0.1:8000").rstrip("/")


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


def query_inventory(
    *,
    product_query: str | None = None,
    office: str | None = None,
    auth_token: str | None = None,
    base_url: str | None = None,
    timeout: float = 5.0,
    client: httpx.Client | None = None,
) -> ToolResult:
    """Consulta `GET /inventory/products` en vivo sin simular datos ni lanzar excepciones."""
    root = (base_url or get_inventory_api_url()).rstrip("/")
    url = f"{root}/inventory/products"
    headers = _build_auth_headers(auth_token)
    params: dict[str, str] = {}
    if office in ("Valencia", "Miami"):
        params["office"] = office

    own_client = client is None
    http = client if client is not None else httpx.Client(timeout=timeout)
    try:
        response = http.get(url, params=params, headers=headers)
    except httpx.TimeoutException:
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "timeout",
            "error_message": "El gestor de inventario tardo demasiado en responder.",
            "status_code": None,
        }
    except httpx.RequestError:
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "unavailable",
            "error_message": "El servicio de inventario no esta disponible en este momento.",
            "status_code": None,
        }
    finally:
        if own_client:
            http.close()

    if response.status_code in (401, 403):
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "auth_error",
            "error_message": "No tienes permisos o credenciales validas para consultar el inventario.",
            "status_code": response.status_code,
        }
    if response.status_code >= 500:
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "service_error",
            "error_message": "El servicio de inventario devolvio un error interno.",
            "status_code": response.status_code,
        }
    if response.status_code != 200:
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "http_error",
            "error_message": f"El servicio de inventario respondio con codigo {response.status_code}.",
            "status_code": response.status_code,
        }

    try:
        items = response.json()
    except ValueError:
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "invalid_response",
            "error_message": "El servicio de inventario devolvio una respuesta no valida.",
            "status_code": 200,
        }

    if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
        return {
            "ok": False,
            "tool": "inventory_tool",
            "error_type": "invalid_response",
            "error_message": "El servicio de inventario devolvio un formato inesperado.",
            "status_code": 200,
        }

    if product_query and product_query.strip():
        matches = [item for item in items if _matches_product_query(item, product_query)]
    else:
        matches = items

    return {
        "ok": True,
        "tool": "inventory_tool",
        "data": {
            "matches": matches,
            "total_products": len(items),
            "query": product_query,
            "office": office,
        },
        "status_code": 200,
    }
