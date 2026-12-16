"""Pruebas unitarias para el cliente MCP (`agents/tools/mcp_client.py`) basado en `langchain-mcp-adapters`."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agents.tools.mcp_client import query_incidents_via_mcp, query_inventory_via_mcp


class _FakeLangChainTool:
    def __init__(self, name: str, handler):
        self.name = name
        self._handler = handler

    async def ainvoke(self, arguments: dict):
        return self._handler(arguments)


class _FakeMultiServerMCPClient:
    def __init__(self, tools: list[_FakeLangChainTool]):
        self._tools = tools

    async def get_tools(self):
        return self._tools


def test_query_incidents_via_mcp_sends_bearer_and_parses_result():
    captured = {}

    def handle_get(args: dict) -> str:
        captured["args"] = args
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "id": 482,
                    "title": "Error VPN Valencia",
                    "status": "in_progress",
                    "branch": "central",
                    "category": "technical_failure",
                },
            }
        )

    def factory(url: str, headers: dict, timeout: float):
        captured["url"] = url
        captured["headers"] = headers
        captured["timeout"] = timeout
        return _FakeMultiServerMCPClient([_FakeLangChainTool("incidents_get", handle_get)])

    res = query_incidents_via_mcp(
        incident_id=482,
        auth_token="tok-oauth-123",
        base_url="http://127.0.0.1:8002/mcp",
        client_factory=factory,
    )

    assert res["ok"] is True
    assert res["data"]["id"] == 482
    assert captured["url"] == "http://127.0.0.1:8002/mcp"
    assert captured["headers"] == {"Authorization": "Bearer tok-oauth-123"}
    assert captured["args"] == {"incident_id": 482}


def test_query_incidents_via_mcp_maps_404_401_and_connection_errors():
    def factory_not_found(url, headers, timeout):
        return _FakeMultiServerMCPClient(
            [
                _FakeLangChainTool(
                    "incidents_get",
                    lambda args: json.dumps(
                        {"ok": False, "error": {"code": "NOT_FOUND", "message": "No existe el ticket #999."}}
                    ),
                )
            ]
        )

    res_404 = query_incidents_via_mcp(incident_id=999, client_factory=factory_not_found)
    assert res_404["ok"] is False
    assert res_404["error_type"] == "not_found"

    def factory_401(url, headers, timeout):
        raise RuntimeError("HTTP 401 Unauthorized")

    res_401 = query_incidents_via_mcp(incident_id=1, client_factory=factory_401)
    assert res_401["ok"] is False
    assert res_401["error_type"] == "auth_error"
    assert res_401["status_code"] == 401

    def factory_down(url, headers, timeout):
        raise ConnectionError("Connection refused")

    res_down = query_incidents_via_mcp(incident_id=1, client_factory=factory_down)
    assert res_down["ok"] is False
    assert res_down["error_type"] == "unavailable"


def test_query_inventory_via_mcp_calls_inventory_query_stock():
    captured = {}

    def handle_stock(args: dict) -> str:
        captured["args"] = args
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "matches": [{"name": "MacBook Pro 14", "sku": "MBP-14", "office": "Valencia", "current_stock": 6}],
                    "total_products": 1,
                },
            }
        )

    def factory(url, headers, timeout):
        return _FakeMultiServerMCPClient([_FakeLangChainTool("inventory_query_stock", handle_stock)])

    res = query_inventory_via_mcp(product_query="MacBook", office="Valencia", client_factory=factory)
    assert res["ok"] is True
    assert captured["args"] == {"product_query": "MacBook", "office": "Valencia"}
    assert len(res["data"]["matches"]) == 1


def test_default_client_factory_bounds_sse_read_timeout_and_preserves_http_status(monkeypatch):
    import httpx
    from datetime import timedelta
    import agents.tools.mcp_client as mcp_client_mod
    from agents.sales_assistant.graph import build_sales_assistant_graph, run_agent

    captured_conn = {}

    class _RecordingClient:
        def __init__(self, connections):
            captured_conn.update(connections["nexova_ops"])

    monkeypatch.setattr(mcp_client_mod, "MultiServerMCPClient", _RecordingClient)
    mcp_client_mod._default_client_factory("http://127.0.0.1:8002/mcp", {"Authorization": "Bearer t"}, 4.0)
    assert captured_conn["timeout"] == timedelta(seconds=4.0)
    assert captured_conn["sse_read_timeout"] == timedelta(seconds=4.0)

    def factory_403_group(url, headers, timeout):
        req = httpx.Request("POST", url)
        err = httpx.HTTPStatusError("forbidden", request=req, response=httpx.Response(403, request=req))
        raise BaseExceptionGroup("stream closed", [err])

    res_403 = query_incidents_via_mcp(incident_id=1, client_factory=factory_403_group)
    assert res_403["ok"] is False
    assert res_403["error_type"] == "auth_error"
    assert res_403["status_code"] == 403

    # Verifica que build_sales_assistant_graph propaga mcp_client_factory a los nodos
    called_with_factory = {"used": False}

    def graph_factory(url, headers, timeout):
        called_with_factory["used"] = True
        return _FakeMultiServerMCPClient(
            [
                _FakeLangChainTool(
                    "incidents_get",
                    lambda args: json.dumps({"ok": True, "data": {"id": 482, "title": "VPN", "status": "open", "branch": "central", "category": "technical_failure"}}),
                )
            ]
        )

    graph = build_sales_assistant_graph(
        mcp_client_factory=graph_factory,
        tool_answer_fn=lambda q, name, res: "Ticket #482 Abierta.",
    )
    state = run_agent("¿Estado del ticket 482?", graph=graph, persist=False)
    assert called_with_factory["used"] is True
    assert state["route"] == "tool_answer"
