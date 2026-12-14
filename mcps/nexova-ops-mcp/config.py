"""Configuracion por variables de entorno del servidor MCP de operaciones de Nexova."""
from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class McpServerSettings:
    """Parametros de arranque, OAuth 2.1 (mcpauth) y URLs de backends reales."""

    host: str
    port: int
    resource_url: str
    oauth_issuer: str
    oauth_server_type: str
    oauth_audience: str | None
    incident_manager_url: str
    inventory_api_url: str
    backend_auth_token: str | None
    http_timeout_seconds: float


def load_settings() -> McpServerSettings:
    """Carga la configuracion desde variables de entorno sin hardcodear tokens."""
    port = int(os.getenv("MCP_PORT", "8002"))
    host = os.getenv("MCP_HOST", "0.0.0.0")
    resource_url = os.getenv("MCP_RESOURCE_URL", f"http://127.0.0.1:{port}/mcp").rstrip("/")
    oauth_issuer = os.getenv("OAUTH_ISSUER", "https://auth.nexova.example").rstrip("/")
    oauth_server_type = os.getenv("OAUTH_AUTH_SERVER_TYPE", "oidc").strip().lower()
    oauth_audience = os.getenv("OAUTH_AUDIENCE", "").strip() or None
    incident_manager_url = os.getenv("INCIDENT_MANAGER_URL", "http://127.0.0.1:8001").rstrip("/")
    inventory_api_url = os.getenv("INVENTORY_API_URL", "http://127.0.0.1:8000").rstrip("/")
    backend_auth_token = os.getenv("BACKEND_AUTH_TOKEN", "").strip() or None
    http_timeout_seconds = float(os.getenv("HTTP_TIMEOUT_SECONDS", "5.0"))

    return McpServerSettings(
        host=host,
        port=port,
        resource_url=resource_url,
        oauth_issuer=oauth_issuer,
        oauth_server_type=oauth_server_type,
        oauth_audience=oauth_audience,
        incident_manager_url=incident_manager_url,
        inventory_api_url=inventory_api_url,
        backend_auth_token=backend_auth_token,
        http_timeout_seconds=http_timeout_seconds,
    )
