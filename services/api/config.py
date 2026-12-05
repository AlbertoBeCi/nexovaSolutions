"""
Configuracion de autenticacion cargada desde variables de entorno (.env).

`.env` vive en services/api/ y nunca se commitea (ver services/api/.gitignore).
`.env.example` documenta las variables sin valores reales.

En produccion (ENVIRONMENT=production, valor por defecto fail-closed), exigir
una SECRET_KEY fuerte y no usar nunca la clave de desarrollo.
"""
from __future__ import annotations

import logging
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

logger = logging.getLogger("config")

load_dotenv(Path(__file__).resolve().parent / ".env")

_DEV_SECRET_KEY = "dev-only-secret-key-nunca-usar-en-produccion"

_IS_TEST_RUN = "pytest" in sys.modules or "PYTEST_CURRENT_TEST" in os.environ
_DEFAULT_ENV = "test" if _IS_TEST_RUN else "production"

ENVIRONMENT = os.environ.get("ENVIRONMENT", _DEFAULT_ENV).strip().lower() or _DEFAULT_ENV

_RAW_SECRET_KEY = os.environ.get("SECRET_KEY", "").strip()
if not _RAW_SECRET_KEY or _RAW_SECRET_KEY == _DEV_SECRET_KEY:
    if ENVIRONMENT == "production":
        raise RuntimeError(
            "SECRET_KEY segura es obligatoria cuando ENVIRONMENT=production. "
            "Define una clave aleatoria fuerte en services/api/.env o en el entorno."
        )
    SECRET_KEY = _DEV_SECRET_KEY
    logger.warning(
        "SECRET_KEY no esta definida en el entorno (%s): usando clave solo de desarrollo.",
        ENVIRONMENT,
    )
else:
    SECRET_KEY = _RAW_SECRET_KEY

ALGORITHM = os.environ.get("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))
PASSWORD_RESET_EXPIRE_MINUTES = int(os.environ.get("PASSWORD_RESET_EXPIRE_MINUTES", "15"))

SESSION_COOKIE_NAME = os.environ.get("SESSION_COOKIE_NAME", "nexova_session")

ALLOW_CONSOLE_RESET_TOKEN_LOG = (
    ENVIRONMENT == "development"
    and os.environ.get("ALLOW_CONSOLE_RESET_TOKEN_LOG", "false").lower() in {"1", "true", "yes"}
)

ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD")

SUPABASE_DATABASE_URL = os.environ.get("SUPABASE_DATABASE_URL")

RESEND_API_KEY = os.environ.get("RESEND_API_KEY")
RESEND_FROM_EMAIL = os.environ.get("RESEND_FROM_EMAIL", "Nexova <onboarding@resend.dev>")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3001")

TELEMETRY_ENDPOINT = os.environ.get("TELEMETRY_ENDPOINT")
TELEMETRY_HMAC_KEY_P1 = os.environ.get("TELEMETRY_HMAC_KEY_P1")
TELEMETRY_INVENTORY_METADATA_PATH = os.environ.get("TELEMETRY_INVENTORY_METADATA_PATH")
