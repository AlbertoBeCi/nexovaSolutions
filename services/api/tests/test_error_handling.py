"""Auditoria de manejo de errores: una excepcion no controlada nunca debe
filtrar un stack trace ni el texto de la excepcion original al cliente."""
from __future__ import annotations

from fastapi.testclient import TestClient

from main import app
from users_db import get_profiles_table, get_users_table


def test_unexpected_error_returns_generic_500_without_leaking_details(
    monkeypatch, users_table, profiles_table, operator_headers
):
    def _boom(*args, **kwargs):
        raise RuntimeError("detalle interno sensible que no debe llegar al cliente")

    app.dependency_overrides[get_users_table] = lambda: users_table
    app.dependency_overrides[get_profiles_table] = lambda: profiles_table
    monkeypatch.setattr("database.get_db", _boom)
    try:
        client = TestClient(app, raise_server_exceptions=False)
        response = client.get("/suppliers", headers=operator_headers)
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 500
    body = response.json()
    assert body == {"detail": "Ha ocurrido un error interno. Intentalo de nuevo mas tarde."}
    assert "detalle interno sensible" not in response.text
    assert "RuntimeError" not in response.text
    assert "Traceback" not in response.text
