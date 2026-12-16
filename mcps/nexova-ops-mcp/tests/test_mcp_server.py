"""Pruebas end-to-end del servidor MCP con OAuth 2.1 (`mcpauth`), scopes, discovery y backends."""
from __future__ import annotations

import json
import logging
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm
from mcpauth.config import AuthServerConfig, AuthServerType, AuthorizationServerMetadata
from starlette.testclient import TestClient

MCP_DIR = Path(__file__).resolve().parents[1]
if str(MCP_DIR) not in sys.path:
    sys.path.insert(0, str(MCP_DIR))

from auth import build_mcp_auth
from clients import IncidentsBackendClient, InventoryBackendClient
from config import McpServerSettings
from server import create_asgi_app


@pytest.fixture(scope="module")
def rsa_jwks_server():
    """Levanta un servidor JWKS local efimero con clave RSA-2048 para validar JWT reales."""
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public_jwk = json.loads(RSAAlgorithm.to_jwk(private_key.public_key()))
    public_jwk["kid"] = "nexova-test-key"
    public_jwk["use"] = "sig"
    public_jwk["alg"] = "RS256"
    jwks_payload = json.dumps({"keys": [public_jwk]}).encode("utf-8")

    class _Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(jwks_payload)

        def log_message(self, format, *args):
            return

    server = HTTPServer(("127.0.0.1", 0), _Handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield private_key, f"http://127.0.0.1:{port}/jwks.json"
    server.shutdown()
    server.server_close()


def _sign_token(private_key, *, scopes: list[str], aud: str = "http://127.0.0.1:8002/mcp", sub: str = "operator@nexova.com", exp_offset: int = 3600) -> str:
    now = int(time.time())
    payload = {
        "iss": "https://auth.nexova.test/oidc",
        "sub": sub,
        "client_id": "nexova-playground-client",
        "aud": aud,
        "scope": " ".join(scopes),
        "iat": now,
        "exp": now + exp_offset,
    }
    return jwt.encode(payload, private_key, algorithm="RS256", headers={"kid": "nexova-test-key"})


def _mcp_post(client: TestClient, payload: dict, token: str | None = None):
    headers = {
        "Accept": "application/json, text/event-stream",
        "Content-Type": "application/json",
    }
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    return client.post("/mcp/", json=payload, headers=headers)


def _parse_mcp_json_body(response) -> dict:
    ct = response.headers.get("content-type", "")
    if "text/event-stream" in ct:
        for line in response.text.splitlines():
            if line.startswith("data: "):
                return json.loads(line[6:])
    return response.json()


def _extract_tool_result(rpc_response: dict) -> dict:
    content = rpc_response["result"]["content"]
    return json.loads(content[0]["text"])


@pytest.fixture()
def mcp_test_env(rsa_jwks_server):
    private_key, jwks_uri = rsa_jwks_server
    backend_calls: list[tuple[str, str, dict | None]] = []

    def incidents_handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content.decode("utf-8")) if request.content else None
        backend_calls.append((request.method, str(request.url), body))
        if request.method == "GET" and request.url.path == "/api/incidents/482":
            return httpx.Response(
                200,
                json={
                    "id": 482,
                    "title": "Fallo VPN Valencia",
                    "description": "Sin acceso VPN",
                    "category": "technical_failure",
                    "status": "open",
                    "origin": "branch",
                    "branch": "central",
                    "created_at": "2026-12-10T10:00:00Z",
                    "updated_at": "2026-12-10T10:00:00Z",
                },
            )
        if request.method == "GET" and request.url.path == "/api/incidents":
            return httpx.Response(200, json=[{"id": 482, "status": "open"}])
        if request.method == "POST" and request.url.path == "/api/incidents":
            return httpx.Response(201, json={"id": 483, **body, "status": "open"})
        if request.method == "PATCH" and request.url.path == "/api/incidents/482/status":
            return httpx.Response(200, json={"id": 482, "status": body["status"]})
        return httpx.Response(404, json={"error": {"code": "not_found", "message": "No existe"}})

    def inventory_handler(request: httpx.Request) -> httpx.Response:
        backend_calls.append((request.method, str(request.url), None))
        return httpx.Response(
            200,
            json=[
                {"id": 1, "name": "MacBook Pro 14", "sku": "MBP-14", "category": "laptops", "office": "Valencia", "current_stock": 6},
            ],
        )

    server_cfg = AuthServerConfig(
        type=AuthServerType.OIDC,
        metadata=AuthorizationServerMetadata(
            issuer="https://auth.nexova.test/oidc",
            authorization_endpoint="https://auth.nexova.test/oidc/auth",
            token_endpoint="https://auth.nexova.test/oidc/token",
            jwks_uri=jwks_uri,
            response_types_supported=["code"],
            code_challenge_methods_supported=["S256"],
        ),
    )
    mcp_auth = build_mcp_auth(server_cfg)
    settings = McpServerSettings(
        host="127.0.0.1",
        port=8002,
        resource_url="http://127.0.0.1:8002/mcp",
        oauth_issuer="https://auth.nexova.test/oidc",
        oauth_server_type="oidc",
        oauth_audience="http://127.0.0.1:8002/mcp",
        incident_manager_url="http://incidents.local",
        inventory_api_url="http://inventory.local",
        backend_auth_token="backend-svc-token",
        http_timeout_seconds=5.0,
    )
    app = create_asgi_app(
        settings=settings,
        mcp_auth=mcp_auth,
        incidents_client=IncidentsBackendClient(
            base_url="http://incidents.local",
            auth_token="backend-svc-token",
            timeout=5.0,
            http_client=httpx.Client(transport=httpx.MockTransport(incidents_handler)),
        ),
        inventory_client=InventoryBackendClient(
            base_url="http://inventory.local",
            auth_token="backend-svc-token",
            timeout=5.0,
            http_client=httpx.Client(transport=httpx.MockTransport(inventory_handler)),
        ),
    )
    with TestClient(app) as client:
        yield client, private_key, backend_calls


def test_oauth_metadata_and_unauthenticated_rejection(mcp_test_env):
    client, private_key, _ = mcp_test_env

    prm = client.get("/.well-known/oauth-protected-resource")
    assert prm.status_code == 200
    assert prm.json()["resource"] == "http://127.0.0.1:8002/mcp"
    assert "incidents:read" in prm.json()["scopes_supported"]

    oauth_meta = client.get("/.well-known/oauth-authorization-server")
    assert oauth_meta.status_code == 200
    assert oauth_meta.json()["issuer"] == "https://auth.nexova.test/oidc"

    # Preflight CORS sin token debe pasar antes de Bearer auth
    preflight = client.options(
        "/mcp/",
        headers={
            "Origin": "https://playground.modelcontextprotocol.io",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert preflight.status_code == 200
    assert "access-control-allow-origin" in preflight.headers

    # Sin token no se puede listar ni invocar tools y devuelve WWW-Authenticate + CORS
    res_no_token = client.post(
        "/mcp/",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        headers={
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
            "Origin": "https://playground.modelcontextprotocol.io",
        },
    )
    assert res_no_token.status_code == 401
    assert 'resource_metadata="http://127.0.0.1:8002/.well-known/oauth-protected-resource"' in res_no_token.headers.get("www-authenticate", "")
    assert "access-control-allow-origin" in res_no_token.headers

    # Token expirado -> 401
    expired = _sign_token(private_key, scopes=["incidents:read"], exp_offset=-120)
    res_expired = _mcp_post(client, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, token=expired)
    assert res_expired.status_code == 401


def test_discovery_and_incidents_read_write_flows(mcp_test_env, caplog):
    client, private_key, backend_calls = mcp_test_env
    read_token = _sign_token(private_key, scopes=["incidents:read"])
    write_token = _sign_token(private_key, scopes=["incidents:read", "incidents:write"])

    # Discovery completo
    list_res = _mcp_post(client, {"jsonrpc": "2.0", "id": 10, "method": "tools/list"}, token=read_token)
    assert list_res.status_code == 200
    tools = _parse_mcp_json_body(list_res)["result"]["tools"]
    names = {t["name"] for t in tools}
    assert {
        "incidents_get",
        "incidents_list",
        "incidents_create",
        "incidents_update_status",
        "inventory_query_stock",
        "inventory_modify_stock",
    }.issubset(names)

    # Lectura permitida con incidents:read
    with caplog.at_level(logging.INFO, logger="nexova.mcp.audit"):
        get_res = _mcp_post(
            client,
            {
                "jsonrpc": "2.0",
                "id": 11,
                "method": "tools/call",
                "params": {"name": "incidents_get", "arguments": {"incident_id": 482}},
            },
            token=read_token,
        )
    assert get_res.status_code == 200
    parsed = _extract_tool_result(_parse_mcp_json_body(get_res))
    assert parsed["ok"] is True
    assert parsed["data"]["id"] == 482
    assert "incidents_get" in caplog.text
    assert read_token not in caplog.text

    # Escritura rechazada con solo incidents:read -> FORBIDDEN
    denied_res = _mcp_post(
        client,
        {
            "jsonrpc": "2.0",
            "id": 12,
            "method": "tools/call",
            "params": {"name": "incidents_update_status", "arguments": {"incident_id": 482, "status": "in_progress"}},
        },
        token=read_token,
    )
    denied_parsed = _extract_tool_result(_parse_mcp_json_body(denied_res))
    assert denied_parsed["ok"] is False
    assert denied_parsed["error"]["code"] == "FORBIDDEN"

    # Crear y cambiar estado via PATCH /api/incidents/{id}/status con incidents:write
    create_res = _mcp_post(
        client,
        {
            "jsonrpc": "2.0",
            "id": 13,
            "method": "tools/call",
            "params": {
                "name": "incidents_create",
                "arguments": {
                    "title": "Error correo Miami",
                    "description": "Falla envio SMTP en Miami",
                    "category": "technical_failure",
                    "origin": "branch",
                    "branch": "miami_office",
                },
            },
        },
        token=write_token,
    )
    assert _extract_tool_result(_parse_mcp_json_body(create_res))["data"]["id"] == 483

    patch_res = _mcp_post(
        client,
        {
            "jsonrpc": "2.0",
            "id": 14,
            "method": "tools/call",
            "params": {"name": "incidents_update_status", "arguments": {"incident_id": 482, "status": "in_progress"}},
        },
        token=write_token,
    )
    patch_parsed = _extract_tool_result(_parse_mcp_json_body(patch_res))
    assert patch_parsed["ok"] is True
    assert patch_parsed["data"]["status"] == "in_progress"
    assert ("PATCH", "http://incidents.local/api/incidents/482/status", {"status": "in_progress"}) in backend_calls


def test_inventory_is_strictly_read_only(mcp_test_env):
    client, private_key, backend_calls = mcp_test_env
    inv_token = _sign_token(private_key, scopes=["inventory:read"])

    before_count = len(backend_calls)
    read_res = _mcp_post(
        client,
        {
            "jsonrpc": "2.0",
            "id": 20,
            "method": "tools/call",
            "params": {"name": "inventory_query_stock", "arguments": {"product_query": "MacBook", "office": "Valencia"}},
        },
        token=inv_token,
    )
    read_parsed = _extract_tool_result(_parse_mcp_json_body(read_res))
    assert read_parsed["ok"] is True
    assert len(read_parsed["data"]["matches"]) == 1
    assert len(backend_calls) == before_count + 1

    # Cualquier intento de escritura es rechazado sin llamar al backend
    write_res = _mcp_post(
        client,
        {
            "jsonrpc": "2.0",
            "id": 21,
            "method": "tools/call",
            "params": {"name": "inventory_modify_stock", "arguments": {"action": "delete", "product_id": 1, "quantity": 10}},
        },
        token=inv_token,
    )
    write_parsed = _extract_tool_result(_parse_mcp_json_body(write_res))
    assert write_parsed["ok"] is False
    assert write_parsed["error"]["code"] == "FORBIDDEN_READ_ONLY"
    assert len(backend_calls) == before_count + 1
