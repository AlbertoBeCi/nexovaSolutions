# `nexova-ops-mcp`

Servidor **Model Context Protocol (MCP)** independiente en Python que expone los servicios operativos reales de Nexova mediante **Streamable HTTP** y autenticación **OAuth 2.1 / OIDC con `mcpauth`** (sin helpers de auth de FastMCP).

## Arranque

Antes de arrancar el servidor, copia `.env.example` a `.env` dentro de `mcps/nexova-ops-mcp/` y configura un `OAUTH_ISSUER` alcanzable (junto con `MCP_RESOURCE_URL` y `BACKEND_AUTH_TOKEN`).

```powershell
uv run --directory mcps/nexova-ops-mcp python server.py
```

## Endpoints

- `GET /.well-known/oauth-authorization-server` (`mcp_auth.metadata_route()`)
- `GET /.well-known/oauth-protected-resource` (RFC 9728 Protected Resource Metadata)
- `GET /health`
- `POST|GET /mcp` (Streamable HTTP protegido por `mcp_auth.bearer_auth_middleware("jwt")`)

## Tools y mínimo privilegio (`scopes`)

| Tool | Scope requerido | Operación real en backend |
| --- | --- | --- |
| `incidents_get` | `incidents:read` | `GET /api/incidents/{id}` |
| `incidents_list` | `incidents:read` | `GET /api/incidents` o `/summary` |
| `incidents_create` | `incidents:write` | `POST /api/incidents` |
| `incidents_update_status` | `incidents:write` | `PATCH /api/incidents/{id}/status` |
| `inventory_query_stock` | `inventory:read` | `GET /inventory/products` (solo lectura) |
| `inventory_modify_stock` | — | Rechaza siempre (`FORBIDDEN_READ_ONLY`) |
