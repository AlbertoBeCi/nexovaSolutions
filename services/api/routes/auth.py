"""
Login, sesion actual (cookie HttpOnly + Bearer), logout y recuperacion/cambio de password (/auth).
"""
from __future__ import annotations

import logging
from typing import Annotated, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from fastapi.security import OAuth2PasswordRequestForm
from jose import JWTError
from starlette.background import BackgroundTask
from starlette.responses import JSONResponse

from config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ALLOW_CONSOLE_RESET_TOKEN_LOG,
    ENVIRONMENT,
    FRONTEND_URL,
    SESSION_COOKIE_NAME,
)
from mailer import send_password_reset_email
from models import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    MessageResponse,
    ResetPasswordRequest,
    Token,
    UserResponse,
)
from rate_limit import enforce_rate_limit
from routes.users import build_user_response
from security import (
    DUMMY_BCRYPT_HASH,
    CurrentUser,
    create_access_token,
    create_password_reset_token,
    decode_access_token,
    decode_password_reset_token,
    extract_session_token,
    get_user_by_email,
    hash_password,
    oauth2_scheme,
    password_fingerprint,
    revoke_token,
    verify_password,
)
from telemetry_capture import bind_actor, record_login
from users_db import ProfilesTable, UsersTable, users_db_lock

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger("auth")

RATE_LIMIT_MAX_ATTEMPTS = 5
RATE_LIMIT_LOGIN_IP_ATTEMPTS = 20
RATE_LIMIT_WINDOW_SECONDS = 15 * 60

INVALID_CREDENTIALS = HTTPException(
    status_code=401,
    detail="Email o contrasena incorrectos.",
    headers={"WWW-Authenticate": "Bearer"},
)

INVALID_RESET_TOKEN = HTTPException(
    status_code=400, detail="El token de reset es invalido, expiro o ya se utilizo."
)

SAME_PASSWORD_ERROR = HTTPException(
    status_code=400, detail="La nueva contrasena debe ser diferente a la actual."
)

INVALID_CURRENT_PASSWORD = HTTPException(
    status_code=401, detail="La contrasena actual no es correcta."
)

RESET_REQUESTED_MESSAGE = (
    "Si el email esta registrado, enviamos instrucciones para restablecer la contrasena."
)


def _client_host(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=(ENVIRONMENT == "production"),
        samesite="lax",
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        secure=(ENVIRONMENT == "production"),
        samesite="lax",
        path="/",
    )


@router.post(
    "/login",
    response_model=Token,
    summary="Inicia sesion y emite un JWT en cookie HttpOnly",
    description="`username` debe ser el email del usuario (formulario OAuth2 estandar).",
)
def login(
    request: Request,
    response: Response,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    users: UsersTable,
    background_tasks: BackgroundTasks,
) -> Token | JSONResponse:
    client_ip = _client_host(request)
    enforce_rate_limit(f"login-ip:{client_ip}", RATE_LIMIT_LOGIN_IP_ATTEMPTS, RATE_LIMIT_WINDOW_SECONDS)
    enforce_rate_limit(
        f"login-acct:{client_ip}:{form_data.username.lower()}",
        RATE_LIMIT_MAX_ATTEMPTS,
        RATE_LIMIT_WINDOW_SECONDS,
    )

    doc = get_user_by_email(users, form_data.username)
    if doc is None or not doc.get("is_active", False):
        # Tiempo constante aproximado frente a cuentas existentes
        verify_password(form_data.password, DUMMY_BCRYPT_HASH)
        return _invalid_login_response()
    if not verify_password(form_data.password, doc["hashed_password"]):
        return _invalid_login_response()

    if doc.get("uuid"):
        bind_actor(doc["uuid"])
    background_tasks.add_task(record_login, True)

    access_token = create_access_token(
        doc["email"], doc["hashed_password"], role=doc.get("role", "user")
    )
    _set_session_cookie(response, access_token)
    return Token(access_token=access_token)


def _invalid_login_response() -> JSONResponse:
    """Return the same 401 body while persisting telemetry after sending it."""
    return JSONResponse(
        status_code=INVALID_CREDENTIALS.status_code,
        content={"detail": INVALID_CREDENTIALS.detail},
        headers=INVALID_CREDENTIALS.headers,
        background=BackgroundTask(record_login, False),
    )


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Cierra sesion, revoca el token activo y limpia la cookie HttpOnly",
)
def logout(
    request: Request,
    response: Response,
    bearer_token: Annotated[Optional[str], Depends(oauth2_scheme)] = None,
) -> MessageResponse:
    token = extract_session_token(request, bearer_token)
    if token:
        try:
            payload = decode_access_token(token)
            revoke_token(payload.get("jti"), payload.get("exp"))
        except JWTError:
            pass
    _clear_session_cookie(response)
    return MessageResponse(detail="Sesion cerrada correctamente.")


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Usuario autenticado actual",
)
def read_current_user(
    current_user: CurrentUser, users: UsersTable, profiles: ProfilesTable
) -> UserResponse:
    return build_user_response(users.get(doc_id=current_user.id), profiles)


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="Solicita el reset de password",
)
def forgot_password(
    payload: ForgotPasswordRequest, request: Request, users: UsersTable
) -> MessageResponse:
    enforce_rate_limit(
        f"forgot-password:{_client_host(request)}",
        RATE_LIMIT_MAX_ATTEMPTS,
        RATE_LIMIT_WINDOW_SECONDS,
    )

    doc = get_user_by_email(users, payload.email)
    if doc is not None and doc.get("is_active", False):
        token = create_password_reset_token(doc["email"], doc["hashed_password"])
        reset_link = f"{FRONTEND_URL}/reset-password?token={token}"
        sent = send_password_reset_email(doc["email"], reset_link)
        if not sent:
            if ALLOW_CONSOLE_RESET_TOKEN_LOG:
                logger.info("Password reset solicitado para %s. Token: %s", doc["email"], token)
            else:
                logger.warning(
                    "No se pudo entregar el email de reset a %s (entorno=%s): el token no se loguea.",
                    doc["email"],
                    ENVIRONMENT,
                )

    return MessageResponse(detail=RESET_REQUESTED_MESSAGE)


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    summary="Confirma el reset y establece la nueva password",
)
def reset_password(
    payload: ResetPasswordRequest, request: Request, users: UsersTable
) -> MessageResponse:
    enforce_rate_limit(
        f"reset-password:{_client_host(request)}",
        RATE_LIMIT_MAX_ATTEMPTS,
        RATE_LIMIT_WINDOW_SECONDS,
    )

    try:
        token_payload = decode_password_reset_token(payload.token)
    except JWTError:
        raise INVALID_RESET_TOKEN

    with users_db_lock:
        doc = get_user_by_email(users, token_payload["sub"])
        if (
            doc is None
            or not doc.get("is_active", False)
            or token_payload.get("pwd_fp") != password_fingerprint(doc["hashed_password"])
        ):
            raise INVALID_RESET_TOKEN
        if verify_password(payload.new_password, doc["hashed_password"]):
            raise SAME_PASSWORD_ERROR

        users.update({"hashed_password": hash_password(payload.new_password)}, doc_ids=[doc.doc_id])

    return MessageResponse(detail="Contrasena actualizada correctamente.")


@router.post(
    "/change-password",
    response_model=Token,
    summary="Cambia la password del usuario autenticado",
)
def change_password(
    request: Request,
    response: Response,
    payload: ChangePasswordRequest,
    current_user: CurrentUser,
    users: UsersTable,
    bearer_token: Annotated[Optional[str], Depends(oauth2_scheme)] = None,
) -> Token:
    enforce_rate_limit(
        f"change-password:{current_user.id}:{_client_host(request)}",
        RATE_LIMIT_MAX_ATTEMPTS,
        RATE_LIMIT_WINDOW_SECONDS,
    )
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise INVALID_CURRENT_PASSWORD
    if verify_password(payload.new_password, current_user.hashed_password):
        raise SAME_PASSWORD_ERROR

    old_token = extract_session_token(request, bearer_token)
    if old_token:
        try:
            old_payload = decode_access_token(old_token)
            revoke_token(old_payload.get("jti"), old_payload.get("exp"))
        except JWTError:
            pass

    new_hash = hash_password(payload.new_password)
    with users_db_lock:
        users.update({"hashed_password": new_hash}, doc_ids=[current_user.id])

    role_val = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    new_token = create_access_token(current_user.email, new_hash, role=role_val)
    _set_session_cookie(response, new_token)
    return Token(access_token=new_token)
