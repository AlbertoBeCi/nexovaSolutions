# Agent Tools (`agents/tools`)

> Versión en español disponible en [`README.es.md`](./README.es.md).

MCP client adapter (`mcp_client.py`) using `langchain-mcp-adapters` (`MultiServerMCPClient` over Streamable HTTP) to connect the LangGraph agent to the authenticated MCP server in `mcps/nexova-ops-mcp/`.

Legacy direct HTTP tools (`incidents_tool.py`, `inventory_tool.py`) have been removed in favor of the MCP server.
