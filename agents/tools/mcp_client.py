"""Cliente MCP del agente LangGraph usando `langchain-mcp-adapters` (Streamable HTTP)."""
from __future__ import annotations

import asyncio
import concurrent.futures
import json
import os
from datetime import timedelta
from typing import Any, Callable, TypedDict

import httpx
from langchain_mcp_adapters.client import MultiServerMCPClient


class ToolResult(TypedDict, total=False):
    """Resultado estructurado consumido por los nodos del grafo LangGraph."""

    ok: bool
    tool: str
    data: Any
    error_type: str
    error_message: str
    status_code: int | None


def get_mcp_server_url() -> str:
    """Devuelve la URL del servidor MCP Streamable HTTP."""
    return os.getenv("MCP_SERVER_URL", "http://127.0.0.1:8002/mcp").strip()


def _resolve_auth_token(auth_token: str | None) -> str | None:
    token = (auth_token or os.getenv("MCP_ACCESS_TOKEN", "")).strip()
    return token or None


def _run_coro_sync(coro: Any) -> Any:
    """Ejecuta una corrutina de forma segura haya o no un event loop activo."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)

    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _extract_payload_from_mcp_output(raw: Any) -> Any:
    """Normaliza la salida devuelta por una tool de `langchain-mcp-adapters`."""
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, list) and raw:
        first = raw[0]
        if isinstance(first, dict) and "text" in first:
            raw = first["text"]
    if isinstance(raw, str):
        try:
            return json.loads(raw)
        except ValueError:
            return {"raw_text": raw}
    return raw


def _map_mcp_error_to_tool_result(tool_alias: str, payload: dict[str, Any]) -> ToolResult:
    err = payload.get("error") or {}
    code = str(err.get("code") or "UPSTREAM_ERROR")
    message = str(err.get("message") or "Error al consultar el servidor MCP.")
    code_map = {
        "UNAUTHENTICATED": ("auth_error", 401),
        "FORBIDDEN": ("auth_error", 403),
        "FORBIDDEN_READ_ONLY": ("auth_error", 403),
        "NOT_FOUND": ("not_found", 404),
        "VALIDATION_ERROR": ("validation_error", 400),
        "UPSTREAM_ERROR": ("service_error", 502),
    }
    error_type, status_code = code_map.get(code, ("service_error", 502))
    return {
        "ok": False,
        "tool": tool_alias,
        "error_type": error_type,
        "error_message": message,
        "status_code": status_code,
    }


def _default_client_factory(
    url: str,
    headers: dict[str, str],
    timeout: float,
) -> MultiServerMCPClient:
    bounded = timedelta(seconds=timeout)
    connection: dict[str, Any] = {
        "transport": "streamable_http",
        "url": url,
        "timeout": bounded,
        "sse_read_timeout": bounded,
    }
    if headers:
        connection["headers"] = headers
    return MultiServerMCPClient({"nexova_ops": connection})


def _extract_http_status(exc: BaseException) -> int | None:
    """Inspecciona recursivamente ExceptionGroup/causas buscando codigos HTTP 401/403."""
    visited: set[int] = set()
    stack: list[BaseException] = [exc]
    while stack:
        current = stack.pop()
        obj_id = id(current)
        if obj_id in visited:
            continue
        visited.add(obj_id)

        if isinstance(current, httpx.HTTPStatusError) and current.response is not None:
            return int(current.response.status_code)
        status_attr = getattr(current, "status_code", None)
        if isinstance(status_attr, int):
            return status_attr

        sub = getattr(current, "exceptions", None)
        if isinstance(sub, (list, tuple)):
            stack.extend(sub)
        if current.__cause__ is not None:
            stack.append(current.__cause__)
        if current.__context__ is not None:
            stack.append(current.__context__)
    return None


async def _call_mcp_tool_async(
    *,
    mcp_tool_name: str,
    arguments: dict[str, Any],
    url: str,
    headers: dict[str, str],
    timeout: float,
    client_factory: Callable[[str, dict[str, str], float], Any],
) -> Any:
    mcp_client = client_factory(url, headers, timeout)
    tools = await mcp_client.get_tools()
    by_name = {tool.name: tool for tool in tools}
    target = by_name.get(mcp_tool_name)
    if target is None:
        raise LookupError(f"Tool MCP '{mcp_tool_name}' no encontrada en discovery.")
    return await target.ainvoke(arguments)


def invoke_mcp_tool(
    *,
    tool_alias: str,
    mcp_tool_name: str,
    arguments: dict[str, Any],
    auth_token: str | None = None,
    base_url: str | None = None,
    timeout: float = 5.0,
    client_factory: Callable[[str, dict[str, str], float], Any] | None = None,
) -> ToolResult:
    """Invoca una tool del servidor MCP mediante `langchain-mcp-adapters` con manejo seguro de fallos."""
    url = (base_url or get_mcp_server_url()).strip()
    token = _resolve_auth_token(auth_token)
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    factory = client_factory or _default_client_factory

    try:
        raw_output = _run_coro_sync(
            asyncio.wait_for(
                _call_mcp_tool_async(
                    mcp_tool_name=mcp_tool_name,
                    arguments=arguments,
                    url=url,
                    headers=headers,
                    timeout=timeout,
                    client_factory=factory,
                ),
                timeout=timeout + 1.0,
            )
        )
    except (TimeoutError, asyncio.TimeoutError):
        return {
            "ok": False,
            "tool": tool_alias,
            "error_type": "timeout",
            "error_message": "El servidor MCP tardo demasiado en responder.",
            "status_code": None,
        }
    except LookupError as exc:
        return {
            "ok": False,
            "tool": tool_alias,
            "error_type": "service_error",
            "error_message": str(exc),
            "status_code": None,
        }
    except Exception as exc:
        http_status = _extract_http_status(exc)
        detail = str(exc)
        if http_status == 401 or "401" in detail or "Unauthorized" in detail:
            return {
                "ok": False,
                "tool": tool_alias,
                "error_type": "auth_error",
                "error_message": "El servidor MCP rechazo las credenciales OAuth (401).",
                "status_code": 401,
            }
        if http_status == 403 or "403" in detail or "Forbidden" in detail:
            return {
                "ok": False,
                "tool": tool_alias,
                "error_type": "auth_error",
                "error_message": "El servidor MCP denego los permisos requeridos (403).",
                "status_code": 403,
            }
        if "timeout" in detail.lower() or "timed out" in detail.lower():
            return {
                "ok": False,
                "tool": tool_alias,
                "error_type": "timeout",
                "error_message": "El servidor MCP tardo demasiado en responder.",
                "status_code": None,
            }
        return {
            "ok": False,
            "tool": tool_alias,
            "error_type": "unavailable",
            "error_message": "El servidor MCP de operaciones no esta disponible en este momento.",
            "status_code": None,
        }

    parsed = _extract_payload_from_mcp_output(raw_output)
    if not isinstance(parsed, dict) or "ok" not in parsed:
        return {
            "ok": False,
            "tool": tool_alias,
            "error_type": "invalid_response",
            "error_message": "El servidor MCP devolvio una respuesta con formato inesperado.",
            "status_code": 200,
        }

    if not parsed.get("ok"):
        return _map_mcp_error_to_tool_result(tool_alias, parsed)

    return {
        "ok": True,
        "tool": tool_alias,
        "data": parsed.get("data"),
        "status_code": 200,
    }


def query_incidents_via_mcp(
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
    client_factory: Callable[[str, dict[str, str], float], Any] | None = None,
) -> ToolResult:
    """Consulta incidencias a traves de `incidents_get` o `incidents_list` del servidor MCP."""
    if incident_id is not None:
        mcp_tool_name = "incidents_get"
        arguments: dict[str, Any] = {"incident_id": incident_id}
    else:
        mcp_tool_name = "incidents_list"
        arguments = {
            k: v
            for k, v in {
                "status": status,
                "branch": branch,
                "category": category,
                "origin": origin,
            }.items()
            if v is not None
        }
        if summary:
            arguments["summary"] = True

    return invoke_mcp_tool(
        tool_alias="incidents_tool",
        mcp_tool_name=mcp_tool_name,
        arguments=arguments,
        auth_token=auth_token,
        base_url=base_url,
        timeout=timeout,
        client_factory=client_factory,
    )


def query_inventory_via_mcp(
    *,
    product_query: str | None = None,
    office: str | None = None,
    auth_token: str | None = None,
    base_url: str | None = None,
    timeout: float = 5.0,
    client_factory: Callable[[str, dict[str, str], float], Any] | None = None,
) -> ToolResult:
    """Consulta stock de inventario (solo lectura) mediante `inventory_query_stock` en el servidor MCP."""
    arguments = {
        k: v
        for k, v in {
            "product_query": product_query,
            "office": office,
        }.items()
        if v is not None
    }
    return invoke_mcp_tool(
        tool_alias="inventory_tool",
        mcp_tool_name="inventory_query_stock",
        arguments=arguments,
        auth_token=auth_token,
        base_url=base_url,
        timeout=timeout,
        client_factory=client_factory,
    )
