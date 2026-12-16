"""Cliente MCP del agente LangGraph para consumir `mcps/nexova-ops-mcp`."""

from agents.tools.mcp_client import (
    ToolResult,
    invoke_mcp_tool,
    query_incidents_via_mcp,
    query_inventory_via_mcp,
)

__all__ = [
    "ToolResult",
    "invoke_mcp_tool",
    "query_incidents_via_mcp",
    "query_inventory_via_mcp",
]
