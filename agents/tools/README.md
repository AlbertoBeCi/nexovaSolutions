# Agent Tools (`agents/tools`)

> Versión en español disponible en [`README.es.md`](./README.es.md).

Real HTTP tools consumed by `agents/sales_assistant` to query live operational services without duplicating or simulating data:

| Tool | Target Service | Default Env Var |
| --- | --- | --- |
| `incidents_tool.py` | `services/incident-manager-api` (`/api/incidents`) | `INCIDENT_MANAGER_URL` (`http://127.0.0.1:8001`) |
| `inventory_tool.py` | `services/api` (`/inventory/products`) | `INVENTORY_API_URL` (`http://127.0.0.1:8000`) |

All tools return a structured `ToolResult` (`ok`, `tool`, `data`, `error_type`, `error_message`, `status_code`) so timeouts, 404s, auth errors, or offline services route cleanly to `tool_error_recovery`.
