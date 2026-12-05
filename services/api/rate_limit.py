"""
Rate limiting con ventana deslizante para endpoints sensibles a fuerza bruta y abuso.

Usa Redis cuando `CELERY_BROKER_URL` / `REDIS_URL` esta disponible (fuera de pytest),
y cae a almacenamiento en memoria por proceso con ventana independiente por clave.
"""
from __future__ import annotations

import os
import time
from threading import Lock
from typing import Any

from fastapi import HTTPException

_lock = Lock()
# key -> (window_seconds, [monotonic_timestamps])
_attempts: dict[str, tuple[int, list[float]]] = {}
_redis_client: Any = None
_redis_checked = False


def _get_redis_rate_client():
    global _redis_client, _redis_checked
    if "PYTEST_CURRENT_TEST" in os.environ:
        return None
    if _redis_checked:
        return _redis_client
    _redis_checked = True
    url = os.environ.get("REDIS_URL") or os.environ.get("CELERY_BROKER_URL")
    if not url or not url.startswith("redis://"):
        return None
    try:
        import redis

        client = redis.Redis.from_url(url, decode_responses=True, socket_connect_timeout=0.5)
        client.ping()
        _redis_client = client
    except Exception:
        _redis_client = None
    return _redis_client


def _prune_expired_keys(now: float) -> None:
    """Elimina claves cuya ventana propia ya expiro."""
    expired = [
        existing_key
        for existing_key, (win_secs, timestamps) in _attempts.items()
        if not timestamps or now - max(timestamps) >= win_secs
    ]
    for existing_key in expired:
        del _attempts[existing_key]


def reset_rate_limits() -> None:
    """Limpia los contadores locales (pensado para fixtures de tests)."""
    with _lock:
        _attempts.clear()


def enforce_rate_limit(key: str, max_attempts: int, window_seconds: int) -> None:
    client = _get_redis_rate_client()
    if client is not None:
        try:
            redis_key = f"nexova:rl:{key}"
            count = client.incr(redis_key)
            if count == 1:
                client.expire(redis_key, window_seconds)
            if count > max_attempts:
                raise HTTPException(
                    status_code=429,
                    detail="Demasiados intentos. Espera unos minutos antes de volver a intentarlo.",
                )
            return
        except HTTPException:
            raise
        except Exception:
            pass

    now = time.monotonic()
    with _lock:
        _prune_expired_keys(now)
        _, existing = _attempts.get(key, (window_seconds, []))
        recent = [t for t in existing if now - t < window_seconds]
        if len(recent) >= max_attempts:
            raise HTTPException(
                status_code=429,
                detail="Demasiados intentos. Espera unos minutos antes de volver a intentarlo.",
            )
        recent.append(now)
        _attempts[key] = (window_seconds, recent)
