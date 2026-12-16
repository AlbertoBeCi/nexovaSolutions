"""Servidor MCP independiente (`nexova-ops-mcp`) con OAuth 2.1 via `mcpauth` y Streamable HTTP."""
from __future__ import annotations

import logging
import os
import time
from typing import Annotated, Any, Literal
from urllib.parse import urlsplit

from fastmcp import FastMCP
from mcpauth import MCPAuth
from pydantic import Field
from starlette.applications import Starlette
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Mount, Route

from audit import log_tool_invocation
from auth import (
    SCOPES_SUPPORTED,
    SCOPE_INCIDENTS_READ,
    SCOPE_INCIDENTS_WRITE,
    SCOPE_INVENTORY_READ,
    build_auth_server_config,
    build_mcp_auth,
    create_bearer_middleware,
    enforce_scope,
    protected_resource_metadata_route,
)
from clients import (
    BRANCHES,
    CATEGORIES,
    OFFICES,
    ORIGINS,
    STATUSES,
    IncidentsBackendClient,
    InventoryBackendClient,
)
from config import McpServerSettings, load_settings
from errors import FORBIDDEN_READ_ONLY, VALIDATION_ERROR, tool_error

logging.basicConfig(level=logging.INFO, format="[%(levelname)s] %(name)s: %(message)s")


def build_mcp_server(
    *,
    mcp_auth: MCPAuth,
    incidents_client: IncidentsBackendClient,
    inventory_client: InventoryBackendClient,
) -> FastMCP:
    """Registra las tools documentadas para discovery y aplica minimo privilegio por scope."""
    mcp = FastMCP(
        name="nexova-ops-mcp",
        instructions=(
            "Servidor MCP de operaciones de Nexova Solutions. "
            "Gestiona tickets del Incidents Manager (lectura y escritura controlada) "
            "y consultas de stock de inventario (estrictamente solo lectura)."
        ),
    )

    @mcp.tool(
        name="incidents_get",
        description=(
            "Consulta el detalle y estado actual de un ticket en el Incidents Manager real "
            "(GET /api/incidents/{id}). Solo lectura. Scope requerido: incidents:read. "
            "Devuelve {ok, data} con id, title, description, category, status, origin, branch, "
            "created_at y updated_at, o {ok: false, error: {code, message}}."
        ),
    )
    def incidents_get(
        incident_id: Annotated[int, Field(ge=1, description="ID numerico entero del ticket (>= 1).")],
    ) -> dict[str, Any]:
        started = time.perf_counter()
        auth_info, auth_err = enforce_scope(mcp_auth, SCOPE_INCIDENTS_READ)
        if auth_err is not None:
            log_tool_invocation(
                tool="incidents_get",
                auth_info=auth_info,
                outcome=auth_err["error"]["code"],
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return auth_err

        result = incidents_client.get_incident(incident_id)
        outcome = "ok" if result.get("ok") else result["error"]["code"]
        log_tool_invocation(
            tool="incidents_get",
            auth_info=auth_info,
            outcome=outcome,
            duration_ms=(time.perf_counter() - started) * 1000,
            details={"incident_id": incident_id},
        )
        return result

    @mcp.tool(
        name="incidents_list",
        description=(
            "Lista incidencias reales filtrando por status, branch, category u origin "
            "(GET /api/incidents), o devuelve el resumen agregado (GET /api/incidents/summary) "
            "cuando summary=true y no hay filtros. Solo lectura. Scope requerido: incidents:read. "
            "Devuelve {ok, data} o {ok: false, error: {code, message}}."
        ),
    )
    def incidents_list(
        status: Annotated[
            Literal["open", "in_progress", "resolved", "discarded"] | None,
            Field(description="Filtro opcional de estado: open, in_progress, resolved o discarded."),
        ] = None,
        branch: Annotated[
            Literal["central", "valencia_operations", "miami_office", "remote"] | None,
            Field(description="Filtro opcional de sede: central, valencia_operations, miami_office o remote."),
        ] = None,
        category: Annotated[
            Literal[
                "technical_failure",
                "process_error",
                "client_complaint",
                "candidate_issue",
                "staff_issue",
                "sla_breach",
                "data_quality",
                "other",
            ]
            | None,
            Field(description="Filtro opcional de categoria de incidencia."),
        ] = None,
        origin: Annotated[
            Literal["customer", "branch", "internal"] | None,
            Field(description="Filtro opcional de origen: customer, branch o internal."),
        ] = None,
        summary: Annotated[
            bool,
            Field(description="Si es true y no hay filtros, consulta /api/incidents/summary."),
        ] = False,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        auth_info, auth_err = enforce_scope(mcp_auth, SCOPE_INCIDENTS_READ)
        if auth_err is not None:
            log_tool_invocation(
                tool="incidents_list",
                auth_info=auth_info,
                outcome=auth_err["error"]["code"],
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return auth_err

        result = incidents_client.list_incidents(
            status=status,
            branch=branch,
            category=category,
            origin=origin,
            summary=summary,
        )
        outcome = "ok" if result.get("ok") else result["error"]["code"]
        log_tool_invocation(
            tool="incidents_list",
            auth_info=auth_info,
            outcome=outcome,
            duration_ms=(time.perf_counter() - started) * 1000,
            details={"summary": summary, "branch": branch, "status": status},
        )
        return result

    @mcp.tool(
        name="incidents_create",
        description=(
            "Crea un nuevo ticket real en el Incidents Manager (POST /api/incidents). "
            "Scope requerido: incidents:write. "
            "Valida title, description, category, origin y branch segun el dominio de Nexova. "
            "Devuelve {ok, data} con el ticket creado o {ok: false, error: {code, message}}."
        ),
    )
    def incidents_create(
        title: Annotated[str, Field(min_length=3, max_length=200, description="Titulo breve del incidente (3-200 chars).")],
        description: Annotated[str, Field(min_length=5, max_length=4000, description="Descripcion detallada (5-4000 chars).")],
        category: Annotated[
            Literal[
                "technical_failure",
                "process_error",
                "client_complaint",
                "candidate_issue",
                "staff_issue",
                "sla_breach",
                "data_quality",
                "other",
            ],
            Field(description="Categoria valida de nexova_shared.incident_constants."),
        ],
        origin: Annotated[
            Literal["customer", "branch", "internal"],
            Field(description="Origen: customer, branch o internal."),
        ],
        branch: Annotated[
            Literal["central", "valencia_operations", "miami_office", "remote"],
            Field(description="Sede: central, valencia_operations, miami_office o remote."),
        ],
    ) -> dict[str, Any]:
        started = time.perf_counter()
        auth_info, auth_err = enforce_scope(mcp_auth, SCOPE_INCIDENTS_WRITE)
        if auth_err is not None:
            log_tool_invocation(
                tool="incidents_create",
                auth_info=auth_info,
                outcome=auth_err["error"]["code"],
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return auth_err

        if category not in CATEGORIES or origin not in ORIGINS or branch not in BRANCHES:
            err = tool_error(VALIDATION_ERROR, "Alguno de los valores de dominio no es valido.")
            log_tool_invocation(
                tool="incidents_create",
                auth_info=auth_info,
                outcome=VALIDATION_ERROR,
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return err

        result = incidents_client.create_incident(
            title=title.strip(),
            description=description.strip(),
            category=category,
            origin=origin,
            branch=branch,
        )
        outcome = "ok" if result.get("ok") else result["error"]["code"]
        log_tool_invocation(
            tool="incidents_create",
            auth_info=auth_info,
            outcome=outcome,
            duration_ms=(time.perf_counter() - started) * 1000,
            details={"category": category, "branch": branch},
        )
        return result

    @mcp.tool(
        name="incidents_update_status",
        description=(
            "Actualiza unicamente el estado de un ticket existente via PATCH /api/incidents/{id}/status. "
            "Scope requerido: incidents:write. "
            "Transiciones validas en backend: open -> in_progress|discarded; in_progress -> resolved|discarded. "
            "Devuelve {ok, data} con el ticket actualizado o {ok: false, error: {code, message}}."
        ),
    )
    def incidents_update_status(
        incident_id: Annotated[int, Field(ge=1, description="ID numerico del ticket (>= 1).")],
        status: Annotated[
            Literal["open", "in_progress", "resolved", "discarded"],
            Field(description="Nuevo estado destino: open, in_progress, resolved o discarded."),
        ],
    ) -> dict[str, Any]:
        started = time.perf_counter()
        auth_info, auth_err = enforce_scope(mcp_auth, SCOPE_INCIDENTS_WRITE)
        if auth_err is not None:
            log_tool_invocation(
                tool="incidents_update_status",
                auth_info=auth_info,
                outcome=auth_err["error"]["code"],
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return auth_err

        if status not in STATUSES:
            err = tool_error(
                VALIDATION_ERROR,
                f"Estado '{status}' no valido. Valores permitidos: {', '.join(STATUSES)}.",
            )
            log_tool_invocation(
                tool="incidents_update_status",
                auth_info=auth_info,
                outcome=VALIDATION_ERROR,
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return err

        result = incidents_client.update_incident_status(incident_id=incident_id, status=status)
        outcome = "ok" if result.get("ok") else result["error"]["code"]
        log_tool_invocation(
            tool="incidents_update_status",
            auth_info=auth_info,
            outcome=outcome,
            duration_ms=(time.perf_counter() - started) * 1000,
            details={"incident_id": incident_id, "status": status},
        )
        return result

    @mcp.tool(
        name="inventory_query_stock",
        description=(
            "Consulta en vivo el stock de inventario (GET /inventory/products). "
            "ESTRICTO SOLO LECTURA: no permite crear, modificar ni eliminar productos. "
            "Scope requerido: inventory:read. "
            "Devuelve {ok, data: {matches, total_products, query, office}}."
        ),
    )
    def inventory_query_stock(
        product_query: Annotated[
            str | None,
            Field(description="Texto opcional para filtrar por nombre, SKU o categoria."),
        ] = None,
        office: Annotated[
            Literal["Valencia", "Miami"] | None,
            Field(description="Sede opcional: Valencia o Miami."),
        ] = None,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        auth_info, auth_err = enforce_scope(mcp_auth, SCOPE_INVENTORY_READ)
        if auth_err is not None:
            log_tool_invocation(
                tool="inventory_query_stock",
                auth_info=auth_info,
                outcome=auth_err["error"]["code"],
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return auth_err

        if office is not None and office not in OFFICES:
            err = tool_error(VALIDATION_ERROR, "La sede debe ser Valencia o Miami.")
            log_tool_invocation(
                tool="inventory_query_stock",
                auth_info=auth_info,
                outcome=VALIDATION_ERROR,
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return err

        result = inventory_client.query_stock(product_query=product_query, office=office)
        outcome = "ok" if result.get("ok") else result["error"]["code"]
        log_tool_invocation(
            tool="inventory_query_stock",
            auth_info=auth_info,
            outcome=outcome,
            duration_ms=(time.perf_counter() - started) * 1000,
            details={"office": office, "has_query": bool(product_query)},
        )
        return result

    @mcp.tool(
        name="inventory_modify_stock",
        description=(
            "POLITICA DE SOLO LECTURA: rechaza explicitamente cualquier intento de crear, "
            "actualizar o eliminar stock en inventario por diseno y por permisos (no existe scope de escritura)."
        ),
    )
    def inventory_modify_stock(
        action: Annotated[str, Field(description="Accion solicitada (siempre rechazada).")] = "update",
        product_id: Annotated[int | None, Field(description="ID de producto (no aplicado).")] = None,
        quantity: Annotated[int | None, Field(description="Cantidad (no aplicada).")] = None,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        auth_info = mcp_auth.auth_info
        if auth_info is None:
            err = tool_error(
                "UNAUTHENTICATED",
                "Se requiere un access token Bearer valido.",
            )
            log_tool_invocation(
                tool="inventory_modify_stock",
                auth_info=None,
                outcome="UNAUTHENTICATED",
                duration_ms=(time.perf_counter() - started) * 1000,
            )
            return err

        err = tool_error(
            FORBIDDEN_READ_ONLY,
            "Operacion rechazada: el modulo de inventario en este servidor MCP es estrictamente de SOLO LECTURA por diseno y por permisos.",
            details={"requested_action": action, "product_id": product_id, "quantity": quantity},
        )
        log_tool_invocation(
            tool="inventory_modify_stock",
            auth_info=auth_info,
            outcome=FORBIDDEN_READ_ONLY,
            duration_ms=(time.perf_counter() - started) * 1000,
            details={"action": action},
        )
        return err

    return mcp


def create_asgi_app(
    *,
    settings: McpServerSettings | None = None,
    mcp_auth: MCPAuth | None = None,
    incidents_client: IncidentsBackendClient | None = None,
    inventory_client: InventoryBackendClient | None = None,
) -> Starlette:
    """Construye la app Starlette con metadata OAuth 2.1 (`mcpauth`) y Streamable HTTP en `/mcp`."""
    cfg = settings or load_settings()
    if mcp_auth is None:
        server_cfg = build_auth_server_config(cfg.oauth_issuer, server_type=cfg.oauth_server_type)
        mcp_auth = build_mcp_auth(server_cfg)

    inc_client = incidents_client or IncidentsBackendClient(
        base_url=cfg.incident_manager_url,
        auth_token=cfg.backend_auth_token,
        timeout=cfg.http_timeout_seconds,
    )
    inv_client = inventory_client or InventoryBackendClient(
        base_url=cfg.inventory_api_url,
        auth_token=cfg.backend_auth_token,
        timeout=cfg.http_timeout_seconds,
    )

    mcp = build_mcp_server(
        mcp_auth=mcp_auth,
        incidents_client=inc_client,
        inventory_client=inv_client,
    )
    mcp_http_app = mcp.http_app(
        path="/",
        transport="streamable-http",
        stateless_http=True,
    )
    parts = urlsplit(cfg.resource_url)
    prm_url = (
        f"{parts.scheme}://{parts.netloc}/.well-known/oauth-protected-resource"
        if parts.scheme and parts.netloc
        else "/.well-known/oauth-protected-resource"
    )
    cors_origins_env = os.getenv("MCP_CORS_ORIGINS", "").strip()
    cors_origins = (
        [o.strip() for o in cors_origins_env.split(",") if o.strip()]
        if cors_origins_env
        else ["*"]
    )
    cors_middleware = Middleware(
        CORSMiddleware,
        allow_origins=cors_origins,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "Accept",
            "Mcp-Session-Id",
            "MCP-Protocol-Version",
        ],
        expose_headers=["Mcp-Session-Id", "WWW-Authenticate"],
    )
    bearer_middleware = create_bearer_middleware(
        mcp_auth,
        audience=cfg.oauth_audience,
        resource_metadata_url=prm_url,
    )

    async def healthcheck(_request: Request) -> JSONResponse:
        return JSONResponse({"status": "ok", "service": "nexova-ops-mcp"})

    return Starlette(
        routes=[
            mcp_auth.metadata_route(),
            protected_resource_metadata_route(
                resource_url=cfg.resource_url,
                issuer=cfg.oauth_issuer,
                scopes_supported=SCOPES_SUPPORTED,
            ),
            Route("/health", healthcheck, methods=["GET"]),
            Mount("/mcp", app=mcp_http_app, middleware=[cors_middleware, bearer_middleware]),
        ],
        lifespan=mcp_http_app.lifespan,
    )


def main() -> None:
    import uvicorn

    cfg = load_settings()
    app = create_asgi_app(settings=cfg)
    uvicorn.run(app, host=cfg.host, port=cfg.port)


if __name__ == "__main__":
    main()
