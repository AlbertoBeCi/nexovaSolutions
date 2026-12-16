# Herramientas del Agente (`agents/tools`)

Adaptador cliente MCP (`mcp_client.py`) basado en `langchain-mcp-adapters` (`MultiServerMCPClient` sobre Streamable HTTP) que conecta el grafo LangGraph con el servidor MCP autenticado en `mcps/nexova-ops-mcp/`.

Las antiguas tools HTTP directas (`incidents_tool.py` e `inventory_tool.py`) han sido eliminadas: todas las consultas operativas pasan ahora por el servidor MCP con OAuth 2.1 (`MCP_SERVER_URL`).
