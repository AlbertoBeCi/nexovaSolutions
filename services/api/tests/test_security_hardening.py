"""Tests de regresion AppSec para los 14 vectores de seguridad endurecidos."""
from __future__ import annotations

from types import SimpleNamespace
from uuid import uuid4

import pytest

import celery_app as celery_module
from analysis import summary_to_csv_bytes
from config import SESSION_COOKIE_NAME
from tasks import register_task_owner
from tests.conftest import insert_user


def test_healthcheck_endpoint(anon_client):
    res = anon_client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_login_issues_httponly_cookie_and_logout_revokes_token(anon_client, users_table):
    insert_user(users_table, "cookie@nexova.com", "Secreta123", role="manager")

    login_res = anon_client.post(
        "/auth/login",
        data={"username": "cookie@nexova.com", "password": "Secreta123"},
    )
    assert login_res.status_code == 200
    assert SESSION_COOKIE_NAME in anon_client.cookies
    set_cookie_header = login_res.headers.get("set-cookie", "").lower()
    assert "httponly" in set_cookie_header
    assert "samesite=lax" in set_cookie_header

    token = login_res.json()["access_token"]
    assert anon_client.get("/auth/me").status_code == 200

    logout_res = anon_client.post("/auth/logout")
    assert logout_res.status_code == 200
    # Tras logout, ni la cookie borrada ni el Bearer revocado siguen siendo validos
    assert anon_client.get("/auth/me").status_code == 401
    assert anon_client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_rbac_blocks_regular_user_from_internal_operations(user_client):
    assert user_client.get("/suppliers").status_code == 403
    assert user_client.post(
        "/suppliers",
        json={
            "name": "Acme",
            "country": "Spain",
            "categories": ["software"],
            "monthly_rate": 100.0,
            "currency": "EUR",
            "status": "active",
        },
    ).status_code == 403
    assert user_client.get("/inventory/products").status_code == 403
    assert user_client.post(
        "/inventory/products",
        json={"name": "Laptop", "sku": "L1", "category": "hardware", "office": "Valencia"},
    ).status_code == 403
    assert user_client.get("/tasks/dlq").status_code == 403
    assert user_client.post(
        "/api/incidents/analyze",
        files={"file": ("tickets.csv", b"a,b\n1,2\n", "text/csv")},
    ).status_code == 403


def test_task_status_idor_blocks_other_users_and_non_admins(anon_client, users_table):
    uid_a, hashed_a = insert_user(users_table, "a@nexova.com", "Secreta123", role="manager")
    _, hashed_b = insert_user(users_table, "b@nexova.com", "Secreta123", role="manager")
    from security import create_access_token

    tok_a = create_access_token("a@nexova.com", hashed_a, role="manager")
    tok_b = create_access_token("b@nexova.com", hashed_b, role="manager")

    register_task_owner("task-a-1", owner_id=uid_a, required_role="operator")
    register_task_owner("task-admin-1", owner_id=uid_a, required_role="admin")

    res_b = anon_client.get("/tasks/task-a-1", headers={"Authorization": f"Bearer {tok_b}"})
    assert res_b.status_code == 403

    res_non_admin = anon_client.get("/tasks/task-admin-1", headers={"Authorization": f"Bearer {tok_a}"})
    assert res_non_admin.status_code == 403


def test_login_rate_limited_after_5_failed_attempts(anon_client, users_table):
    insert_user(users_table, "target@nexova.com", "Secreta123", role="user")
    for _ in range(5):
        r = anon_client.post(
            "/auth/login",
            data={"username": "target@nexova.com", "password": "wrong"},
        )
        assert r.status_code == 401
    blocked = anon_client.post(
        "/auth/login",
        data={"username": "target@nexova.com", "password": "Secreta123"},
    )
    assert blocked.status_code == 429


def test_incidents_upload_enforces_size_limit_binary_check_and_csv_formula_neutralization(
    operator_client, monkeypatch
):
    monkeypatch.setattr(celery_module, "_get_redis_client", lambda: None)
    oversized = b"a" * (5 * 1024 * 1024 + 10)
    res_big = operator_client.post(
        "/api/incidents/analyze",
        files={"file": ("big.csv", oversized, "text/csv")},
    )
    assert res_big.status_code == 413

    res_bin = operator_client.post(
        "/api/incidents/analyze",
        files={"file": ("bin.csv", b"col1\x00\x01\x02", "text/csv")},
    )
    assert res_bin.status_code == 400

    # Neutralizacion de formulas en exportacion CSV
    summary = {
        "source_file": "=HYPERLINK(\"http://evil.test\",\"click\")",
        "total_records": 1,
        "valid_records": 1,
        "invalid_records": 0,
        "invalid_breakdown": {
            "missing_company": 0,
            "invalid_category": 0,
            "short_description": 0,
            "invalid_agent_id": 0,
            "invalid_email": 0,
            "closed_no_score": 0,
            "score_out_of_range": 0,
        },
        "categories": {},
        "statuses": {},
        "satisfaction": {
            "closed_tickets": 0,
            "scored_tickets": 0,
            "average_score": 0.0,
            "distribution": {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0},
        },
    }
    csv_text = summary_to_csv_bytes(summary).decode("utf-8")
    assert "'=HYPERLINK" in csv_text


def test_telemetry_blocks_server_events_caps_batch_and_strips_server_tags(anon_client, monkeypatch):
    captured = []
    monkeypatch.setattr("routes.telemetry.receive_events", lambda batch: captured.extend(batch.events))

    # Lote > 100 rechazado con 422
    assert anon_client.post("/telemetry/events", json={"events": [{}] * 101}).status_code == 422

    forged = {
        "eventId": str(uuid4()),
        "timestamp": "2026-11-02T12:00:00Z",
        "sessionId": str(uuid4()),
        "userId": None,
        "event_type": "inbound_order_created",
        "schemaVersion": "1.0.0",
        "requestId": str(uuid4()),
        "properties": {"unit_cost_minor": 999999, "authority": "server"},
    }
    valid_client = {
        **forged,
        "eventId": str(uuid4()),
        "event_type": "page_viewed",
        "properties": {"ui_language": "es", "authority": "server", "total_cost_minor": 500},
    }
    res = anon_client.post("/telemetry/events", json={"events": [forged, valid_client]})
    assert res.status_code == 200
    assert res.json() == {"received": 2, "stored": 0, "rejected": 1}
    assert len(captured) == 1
    assert captured[0].properties["authority"] == "client"
    assert "total_cost_minor" not in captured[0].properties


def test_numeric_upper_bounds_and_dlq_query_bounds(admin_client):
    bad_supplier = {
        "name": "Overpriced",
        "country": "USA",
        "categories": ["software"],
        "monthly_rate": 10_000_001.0,
        "currency": "USD",
        "status": "active",
    }
    assert admin_client.post("/suppliers", json=bad_supplier).status_code == 422
    assert admin_client.get("/tasks/dlq?limit=0").status_code == 422
    assert admin_client.get("/tasks/dlq?limit=201").status_code == 422
