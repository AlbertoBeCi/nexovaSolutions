# `nexova-ops-mcp`

> Versión en español disponible en [`README.es.md`](./README.es.md).

Independent **Model Context Protocol (MCP)** server exposing Nexova's operational backends over **Streamable HTTP** and secured with **OAuth 2.1 / OIDC via `mcpauth`**.

## Run

Before starting the server, copy `.env.example` to `.env` inside `mcps/nexova-ops-mcp/` and configure a reachable `OAUTH_ISSUER` (plus `MCP_RESOURCE_URL` and `BACKEND_AUTH_TOKEN`).

```powershell
uv run --directory mcps/nexova-ops-mcp python server.py
```

## Endpoints

- `GET /.well-known/oauth-authorization-server` (`mcpauth` metadata route)
- `GET /.well-known/oauth-protected-resource` (RFC 9728 Protected Resource Metadata)
- `GET /health`
- `POST|GET /mcp` (Streamable HTTP protected by `mcp_auth.bearer_auth_middleware("jwt")`)

## Tools & Scopes

- `incidents_get` (`incidents:read`)
- `incidents_list` (`incidents:read`)
- `incidents_create` (`incidents:write`)
- `incidents_update_status` (`incidents:write`, calls `PATCH /api/incidents/{id}/status`)
- `inventory_query_stock` (`inventory:read`, read-only `GET /inventory/products`)
- `inventory_modify_stock` (always rejects with `FORBIDDEN_READ_ONLY`)
