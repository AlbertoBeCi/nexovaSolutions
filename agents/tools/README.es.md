# Herramientas Externas del Agente (`agents/tools`)

Tools HTTP reales que conectan el grafo de LangGraph con los servicios operativos de Nexova sin simular datos ni crear datasets paralelos:

| Tool | Servicio destino | Variable de entorno por defecto |
| --- | --- | --- |
| `incidents_tool.py` | `services/incident-manager-api` (`/api/incidents`, `/{id}`, `/summary`) | `INCIDENT_MANAGER_URL` (`http://127.0.0.1:8001`) |
| `inventory_tool.py` | `services/api` (`/inventory/products`) | `INVENTORY_API_URL` (`http://127.0.0.1:8000`) |

Ambas tools devuelven un `ToolResult` estructurado (`ok`, `tool`, `data`, `error_type`, `error_message`, `status_code`), evitando excepciones no controladas y permitiendo la transición explícita a `tool_error_recovery`.
