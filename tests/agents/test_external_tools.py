"""Pruebas unitarias para las tools HTTP reales (`incidents_tool` e `inventory_tool`)."""
from __future__ import annotations

import sys
from pathlib import Path

import httpx

REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from agents.tools.incidents_tool import query_incidents
from agents.tools.inventory_tool import query_inventory


def test_query_incidents_by_id_sends_bearer_and_returns_data():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("Authorization")
        return httpx.Response(
            200,
            json={
                "id": 482,
                "title": "Error VPN Valencia",
                "status": "in_progress",
                "branch": "Valencia",
                "category": "infraestructura",
            },
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    res = query_incidents(incident_id=482, auth_token="tok-123", base_url="http://incidents.local", client=client)

    assert res["ok"] is True
    assert res["data"]["id"] == 482
    assert res["data"]["status"] == "in_progress"
    assert captured["url"] == "http://incidents.local/api/incidents/482"
    assert captured["auth"] == "Bearer tok-123"


def test_query_incidents_handles_summary_404_401_500_timeout_and_connect_error():
    summary_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"total": 12}))
    )
    assert query_incidents(summary=True, base_url="http://incidents.local", client=summary_client)["data"]["total"] == 12

    not_found_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(404, json={"detail": "not found"}))
    )
    res_404 = query_incidents(incident_id=999, base_url="http://incidents.local", client=not_found_client)
    assert res_404["ok"] is False
    assert res_404["error_type"] == "not_found"
    assert "#999" in res_404["error_message"]

    auth_client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(401)))
    assert query_incidents(incident_id=1, base_url="http://incidents.local", client=auth_client)["error_type"] == "auth_error"

    err_500_client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(500)))
    assert query_incidents(incident_id=1, base_url="http://incidents.local", client=err_500_client)["error_type"] == "service_error"

    def raise_timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timeout", request=request)

    timeout_client = httpx.Client(transport=httpx.MockTransport(raise_timeout))
    assert query_incidents(incident_id=1, base_url="http://incidents.local", client=timeout_client)["error_type"] == "timeout"

    def raise_connect(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    down_client = httpx.Client(transport=httpx.MockTransport(raise_connect))
    assert query_incidents(incident_id=1, base_url="http://incidents.local", client=down_client)["error_type"] == "unavailable"

    filtered_urls = []

    def filtered_handler(request: httpx.Request) -> httpx.Response:
        filtered_urls.append(str(request.url))
        return httpx.Response(200, json=[])

    filtered_client = httpx.Client(transport=httpx.MockTransport(filtered_handler))
    res_filtered = query_incidents(summary=True, branch="central", base_url="http://incidents.local", client=filtered_client)
    assert res_filtered["ok"] is True
    assert filtered_urls == ["http://incidents.local/api/incidents?branch=central"]

    bad_json_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, content=b"not-json"))
    )
    res_bad_json = query_incidents(incident_id=1, base_url="http://incidents.local", client=bad_json_client)
    assert res_bad_json["ok"] is False
    assert res_bad_json["error_type"] == "invalid_response"


def test_query_inventory_filters_by_product_and_office_and_handles_failures():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        return httpx.Response(
            200,
            json=[
                {"id": 1, "name": "MacBook Pro 14", "sku": "MBP-14", "category": "laptops", "office": "Valencia", "current_stock": 6},
                {"id": 2, "name": "Monitor Dell 27", "sku": "MON-27", "category": "monitores", "office": "Valencia", "current_stock": 0},
            ],
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    res = query_inventory(product_query="MacBook", office="Valencia", base_url="http://inv.local", client=client)

    assert res["ok"] is True
    assert captured["url"] == "http://inv.local/inventory/products?office=Valencia"
    assert len(res["data"]["matches"]) == 1
    assert res["data"]["matches"][0]["current_stock"] == 6

    err_client = httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(503)))
    assert query_inventory(base_url="http://inv.local", client=err_client)["error_type"] == "service_error"

    def raise_connect(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down", request=request)

    down_client = httpx.Client(transport=httpx.MockTransport(raise_connect))
    assert query_inventory(base_url="http://inv.local", client=down_client)["error_type"] == "unavailable"

    bad_json_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, content=b"{bad"))
    )
    assert query_inventory(base_url="http://inv.local", client=bad_json_client)["error_type"] == "invalid_response"

    malformed_client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, json={"unexpected": "dict"}))
    )
    assert query_inventory(base_url="http://inv.local", client=malformed_client)["error_type"] == "invalid_response"
