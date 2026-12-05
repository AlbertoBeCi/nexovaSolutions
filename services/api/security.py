"""
Infraestructura de seguridad transversal: hashing de contrasenas, JWT en cookie
HttpOnly o Bearer, revocacion y dependencias RBAC.
"""
from __future__ import annotations

import hashlib
import os
import time as time_mod
import uuid
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Annotated, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from tinydb import where

from config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ALGORITHM,
    PASSWORD_RESET_EXPIRE_MINUTES,
    SECRET_KEY,
    SESSION_COOKIE_NAME,
)
from models import RoleEnum, UserInDB
from telemetry_capture import bind_actor, record_session_rejection
from users_db import UsersTable, ensure_user_uuid

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)

CREDENTIALS_ERROR = HTTPException(
    status_code=401,
    detail="Credenciales invalidas o token expirado.",
    headers={"WWW-Authenticate": "Bearer"},
)

# Hash dummy precomputado para mitigar side-channels de tiempo en /auth/login.
DUMMY_BCRYPT_HASH = pwd_context.hash("nexova-dummy-timing-guard-2026")

_revoked_lock = Lock()
_revoked_jtis: dict[str, float] = {}


def _get_redis_revocation_client():
    if "PYTEST_CURRENT_TEST" in os.environ:
        return None
    url = os.environ.get("REDIS_URL") or os.environ.get("CELERY_BROKER_URL")
    if not url or not url.startswith("redis://"):
        return None
    try:
        import redis

        return redis.Redis.from_url(url, decode_responses=True, socket_connect_timeout=0.5)
    except Exception:
        return None


def revoke_token(jti: Optional[str], exp: Optional[float]) -> None:
    """Marca un JTI como revocado hasta su expiracion natural."""
    if not jti:
        return
    now = time_mod.time()
    ttl = max(60, int((exp or (now + ACCESS_TOKEN_EXPIRE_MINUTES * 60)) - now))
    client = _get_redis_revocation_client()
    if client is not None:
        try:
            client.setex(f"nexova:revoked_jti:{jti}", ttl, "1")
            return
        except Exception:
            pass
    with _revoked_lock:
        expired = [k for k, deadline in _revoked_jtis.items() if deadline <= now]
        for k in expired:
            del _revoked_jtis[k]
        _revoked_jtis[jti] = now + ttl


def is_token_revoked(jti: Optional[str]) -> bool:
    if not jti:
        return False
    client = _get_redis_revocation_client()
    if client is not None:
        try:
            if client.exists(f"nexova:revoked_jti:{jti}"):
                return True
        except Exception:
            pass
    now = time_mod.time()
    with _revoked_lock:
        deadline = _revoked_jtis.get(jti)
        if deadline is None:
            return False
        if deadline <= now:
            del _revoked_jtis[jti]
            return False
        return True


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def password_fingerprint(hashed_password: str) -> str:
    return hashlib.sha256(hashed_password.encode("utf-8")).hexdigest()


def create_access_token(
    subject: str,
    hashed_password: str,
    expires_delta: Optional[timedelta] = None,
    role: str = "user",
) -> str:
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    payload = {
        "sub": subject,
        "type": "access",
        "role": role,
        "jti": uuid.uuid4().hex,
        "iat": int(now.timestamp()),
        "pwd_fp": password_fingerprint(hashed_password),
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def get_user_by_email(table, email: str):
    return table.get(where("email") == email)


def extract_session_token(
    request: Request,
    bearer_token: Optional[str],
) -> Optional[str]:
    """Lee el token prioritariamente desde cookie HttpOnly y opcionalmente Bearer."""
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    return bearer_token


def get_current_user(
    request: Request,
    bearer_token: Annotated[Optional[str], Depends(oauth2_scheme)],
    table: UsersTable,
) -> UserInDB:
    token = extract_session_token(request, bearer_token)
    if not token:
        raise CREDENTIALS_ERROR

    try:
        payload = decode_access_token(token)
        email = payload.get("sub")
    except JWTError:
        try:
            expired = jwt.decode(
                token, SECRET_KEY, algorithms=[ALGORITHM], options={"verify_exp": False}
            )
            if (
                expired.get("type") == "access"
                and isinstance(expired.get("exp"), (int, float))
                and expired["exp"] <= time_mod.time()
            ):
                record_session_rejection(token, "token_expired")
        except JWTError:
            pass
        raise CREDENTIALS_ERROR

    if email is None or payload.get("type") != "access":
        raise CREDENTIALS_ERROR

    if is_token_revoked(payload.get("jti")):
        record_session_rejection(token, "token_revoked")
        raise CREDENTIALS_ERROR

    doc = get_user_by_email(table, email)
    if doc is None or not doc.get("is_active", False):
        record_session_rejection(token, "account_deleted" if doc is None else "account_inactive")
        raise CREDENTIALS_ERROR
    if payload.get("pwd_fp") != password_fingerprint(doc["hashed_password"]):
        record_session_rejection(token, "password_changed")
        raise CREDENTIALS_ERROR

    ensure_user_uuid(table, doc.doc_id)
    doc = table.get(doc_id=doc.doc_id)
    user = UserInDB(id=doc.doc_id, **doc)
    bind_actor(user.uuid)
    return user


def create_password_reset_token(email: str, hashed_password: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=PASSWORD_RESET_EXPIRE_MINUTES)
    payload = {
        "sub": email,
        "type": "password_reset",
        "pwd_fp": password_fingerprint(hashed_password),
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_password_reset_token(token: str) -> dict:
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    if payload.get("sub") is None or payload.get("type") != "password_reset":
        raise JWTError("Token de reset invalido.")
    return payload


CurrentUser = Annotated[UserInDB, Depends(get_current_user)]


def get_current_admin(current_user: CurrentUser) -> UserInDB:
    if current_user.role != RoleEnum.ADMIN:
        raise HTTPException(status_code=403, detail="Requiere permisos de administrador.")
    return current_user


def require_roles(*allowed_roles: RoleEnum | str):
    """Dependencia RBAC reutilizable para restringir rutas por rol."""
    allowed_values = {
        r.value if isinstance(r, RoleEnum) else str(r) for r in allowed_roles
    }

    def _checker(current_user: CurrentUser) -> UserInDB:
        role_val = (
            current_user.role.value
            if isinstance(current_user.role, RoleEnum)
            else str(current_user.role)
        )
        if role_val not in allowed_values:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes permisos suficientes para acceder a este recurso.",
            )
        return current_user

    return _checker


get_current_operator = require_roles(RoleEnum.ADMIN, RoleEnum.MANAGER)


def ensure_self_or_admin(current_user: UserInDB, target_user_id: int) -> None:
    if current_user.id != target_user_id and current_user.role != RoleEnum.ADMIN:
        raise HTTPException(
            status_code=403, detail="No tienes permiso para acceder a este recurso."
        )
