"""
Configuracion del gestor de incidencias, cargada desde variables de entorno
(.env). `.env` vive en services/incident-manager-api/ y nunca se commitea
(ver .gitignore); `.env.example` documenta las variables sin valores reales.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

_IS_TEST_RUN = "pytest" in sys.modules or "PYTEST_CURRENT_TEST" in os.environ
_DEFAULT_ENV = "test" if _IS_TEST_RUN else "production"
ENVIRONMENT = os.environ.get("ENVIRONMENT", _DEFAULT_ENV).strip().lower() or _DEFAULT_ENV

_DEV_SECRET_KEY = "dev-only-secret-key-nunca-usar-en-produccion"
_RAW_SECRET_KEY = os.environ.get("SECRET_KEY", "").strip()
if not _RAW_SECRET_KEY or _RAW_SECRET_KEY == _DEV_SECRET_KEY:
    if ENVIRONMENT == "production":
        raise RuntimeError("SECRET_KEY segura es obligatoria cuando ENVIRONMENT=production.")
    SECRET_KEY = _DEV_SECRET_KEY
else:
    SECRET_KEY = _RAW_SECRET_KEY

SESSION_COOKIE_NAME = os.environ.get("SESSION_COOKIE_NAME", "nexova_session")

_DEFAULT_DB_PATH = Path(__file__).resolve().parent / "data" / "incidents.db"
DATABASE_URL = os.environ.get(
    "INCIDENTS_DATABASE_URL", f"sqlite:///{_DEFAULT_DB_PATH.as_posix()}"
)

API_HOST = os.environ.get("API_HOST", "0.0.0.0")
API_PORT = int(os.environ.get("API_PORT", "8001"))

# Frontends de desarrollo: uis/backoffice (3000) y uis/application (3001),
# mismo valor por defecto que services/api/main.py.
DEFAULT_CORS_ORIGINS = (
    "http://localhost:3000,http://127.0.0.1:3000,"
    "http://localhost:3001,http://127.0.0.1:3001"
)
CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGINS", DEFAULT_CORS_ORIGINS).split(",")
    if origin.strip()
]
