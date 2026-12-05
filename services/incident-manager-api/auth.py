"""Verificacion de JWT compartido (cookie HttpOnly o Bearer) y RBAC."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any

from fastapi import HTTPException, Request, status

import config

ALLOWED_OPERATOR_ROLES = frozenset({"admin", "manager"})


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def verify_jwt_hs256(token: str, secret: str) -> dict[str, Any]:
    """Verifica firma HS256, algoritmo, tipo 'access' y expiracion sin deps externas."""
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Formato JWT invalido")
    header_b64, payload_b64, sig_b64 = parts

    header = json.loads(_b64url_decode(header_b64))
    if header.get("alg") != "HS256":
        raise ValueError("Algoritmo JWT no permitido")

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    actual_sig = _b64url_decode(sig_b64)
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise ValueError("Firma JWT invalida")

    payload = json.loads(_b64url_decode(payload_b64))
    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or exp <= time.time():
        raise ValueError("Token expirado")
    if payload.get("type") != "access" or not payload.get("sub"):
        raise ValueError("Claims JWT invalidos")
    return payload


def require_operator(request: Request) -> dict[str, Any]:
    token = request.cookies.get(config.SESSION_COOKIE_NAME)
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales requeridas.",
        )

    try:
        payload = verify_jwt_hs256(token, config.SECRET_KEY)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales invalidas o token expirado.",
        ) from None

    if payload.get("role") not in ALLOWED_OPERATOR_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tienes permisos suficientes para gestionar incidencias.",
        )
    return payload
