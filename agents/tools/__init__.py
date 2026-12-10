"""Tools HTTP reales para consultar servicios operativos de Nexova."""

from agents.tools.incidents_tool import ToolResult, query_incidents
from agents.tools.inventory_tool import query_inventory

__all__ = [
    "ToolResult",
    "query_incidents",
    "query_inventory",
]
