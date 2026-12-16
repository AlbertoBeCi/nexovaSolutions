"""Cableado OAuth 2.1 / OIDC exclusivamente mediante `mcpauth` (sin helpers de FastMCP)."""
from __future__ import annotations

from typing import Any

from mcpauth import MCPAuth
from mcpauth.config import AuthServerConfig, AuthServerType
from mcpauth.utils import fetch_server_config
from starlette.middleware import Middleware
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from errors import FORBIDDEN, UNAUTHENTICATED, tool_error

SCOPE_INCIDENTS_READ = "incidents:read"
SCOPE_INCIDENTS_WRITE = "incidents:write"
SCOPE_INVENTORY_READ = "inventory:read"

SCOPES_SUPPORTED: tuple[str, ...] = (
    SCOPE_INCIDENTS_READ,
    SCOPE_INCIDENTS_WRITE,
    SCOPE_INVENTORY_READ,
)


def build_auth_server_config(
    issuer: str,
    *,
    server_type: str = "oidc",
) -> AuthServerConfig:
    """Descubre la configuracion OIDC/OAuth del proveedor mediante `mcpauth`."""
    kind = AuthServerType.OAUTH if server_type == "oauth" else AuthServerType.OIDC
    return fetch_server_config(issuer, kind)


def build_mcp_auth(auth_server_config: AuthServerConfig) -> MCPAuth:
    """Instancia `MCPAuth` como resource server sin usar helpers de FastMCP."""
    return MCPAuth(server=auth_server_config)


def create_bearer_middleware(
    mcp_auth: MCPAuth,
    *,
    audience: str | None = None,
    required_scopes: list[str] | None = None,
    show_error_details: bool = False,
    resource_metadata_url: str | None = None,
) -> Middleware:
    """Construye el middleware JWT Bearer de `mcpauth` y añade `WWW-Authenticate` en 401."""
    base_cls = mcp_auth.bearer_auth_middleware(
        "jwt",
        audience=audience,
        required_scopes=required_scopes,
        show_error_details=show_error_details,
    )

    if not resource_metadata_url:
        return Middleware(base_cls)

    class _ResourceMetadataBearerMiddleware:
        def __init__(self, app: Any) -> None:
            self._inner = base_cls(app)

        async def __call__(self, scope: Any, receive: Any, send: Any) -> None:
            if scope.get("type") != "http":
                await self._inner(scope, receive, send)
                return

            async def send_with_challenge(message: dict[str, Any]) -> None:
                if message.get("type") == "http.response.start" and message.get("status") == 401:
                    headers = list(message.get("headers") or [])
                    has_prm = False
                    updated_headers: list[tuple[bytes, bytes]] = []
                    for key, val in headers:
                        if key.lower() == b"www-authenticate":
                            decoded = val.decode("latin-1")
                            if "resource_metadata=" in decoded:
                                has_prm = True
                                updated_headers.append((key, val))
                            else:
                                prefix = f"{decoded}, " if decoded.strip() else "Bearer "
                                new_val = f'{prefix}resource_metadata="{resource_metadata_url}"'.encode("latin-1")
                                has_prm = True
                                updated_headers.append((key, new_val))
                        else:
                            updated_headers.append((key, val))
                    if not has_prm:
                        updated_headers.append(
                            (
                                b"www-authenticate",
                                f'Bearer resource_metadata="{resource_metadata_url}"'.encode("latin-1"),
                            )
                        )
                    message = {**message, "headers": updated_headers}
                await send(message)

            await self._inner(scope, receive, send_with_challenge)

    return Middleware(_ResourceMetadataBearerMiddleware)


def protected_resource_metadata_route(
    *,
    resource_url: str,
    issuer: str,
    scopes_supported: tuple[str, ...] = SCOPES_SUPPORTED,
) -> Route:
    """Expone RFC 9728 Protected Resource Metadata en `/.well-known/oauth-protected-resource`."""

    async def prm_endpoint(_request: Request) -> JSONResponse:
        return JSONResponse(
            {
                "resource": resource_url,
                "authorization_servers": [issuer],
                "scopes_supported": list(scopes_supported),
                "bearer_methods_supported": ["header"],
            },
            headers={
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, OPTIONS",
            },
        )

    return Route(
        "/.well-known/oauth-protected-resource",
        prm_endpoint,
        methods=["GET", "OPTIONS"],
    )


def enforce_scope(mcp_auth: MCPAuth, required_scope: str) -> tuple[Any | None, dict[str, Any] | None]:
    """Verifica autenticacion y scope minimo requerido en `mcp_auth.auth_info`."""
    auth_info = mcp_auth.auth_info
    if auth_info is None:
        return None, tool_error(
            UNAUTHENTICATED,
            "Se requiere un access token Bearer valido para invocar esta herramienta.",
        )

    scopes = set(getattr(auth_info, "scopes", None) or [])
    if required_scope not in scopes:
        return auth_info, tool_error(
            FORBIDDEN,
            f"Permisos insuficientes: se requiere el scope '{required_scope}'.",
            details={"required_scope": required_scope, "granted_scopes": sorted(scopes)},
        )

    return auth_info, None
