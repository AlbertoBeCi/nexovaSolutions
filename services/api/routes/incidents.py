"""
Endpoints de analisis de tickets de soporte (/api/incidents).

Exponen via HTTP la misma logica de validacion/metricas que
scripts/analyze.py, para que el CSV se pueda subir desde un frontend o
cualquier cliente HTTP en lugar de ejecutarse por linea de comandos.
"""
from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response

from analysis import InvalidCsvError, summary_to_csv_bytes, validate_csv_bytes
from models import ErrorResponse
from routes.tasks import TaskAcceptedResponse
from security import CurrentUser, get_current_operator
from tasks import (
    analyze_incidents_csv_task,
    get_last_result_shared,
    register_task_owner,
    store_upload_payload,
)

router = APIRouter(
    prefix="/api/incidents",
    tags=["incidents"],
    dependencies=[Depends(get_current_operator)],
)

MAX_CSV_BYTES = 5 * 1024 * 1024
ALLOWED_CSV_MIMES = {
    "text/csv",
    "application/csv",
    "text/plain",
    "application/vnd.ms-excel",
    "application/octet-stream",
}


def _sanitize_filename(filename: str) -> str:
    base = Path(filename).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base).lstrip("=+-@")
    return (cleaned or "upload.csv")[:120]


@router.post(
    "/analyze",
    response_model=TaskAcceptedResponse,
    status_code=202,
    summary="Encola el analisis asincrono de un CSV de tickets de soporte",
    description=(
        "Requiere rol admin o manager. Valida el archivo CSV de entrada (max 5 MB), "
        "encola el procesamiento en Celery y devuelve 202 Accepted con un `task_id`."
    ),
    responses={
        400: {
            "model": ErrorResponse,
            "description": "El archivo no se adjunto, no es un CSV o le faltan columnas requeridas.",
        },
        413: {
            "model": ErrorResponse,
            "description": "El archivo supera el limite maximo de 5 MB.",
        },
    },
)
async def analyze_incidents(
    current_user: CurrentUser,
    file: UploadFile = File(..., description="Archivo CSV de tickets de soporte"),
) -> TaskAcceptedResponse:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail="El archivo debe tener extension .csv.",
        )

    if file.content_type:
        mime = file.content_type.split(";")[0].strip().lower()
        if mime not in ALLOWED_CSV_MIMES:
            raise HTTPException(
                status_code=400,
                detail="Tipo MIME no permitido. Sube un archivo CSV valido.",
            )

    chunks: list[bytes] = []
    total_size = 0
    while chunk := await file.read(64 * 1024):
        total_size += len(chunk)
        if total_size > MAX_CSV_BYTES:
            raise HTTPException(
                status_code=413,
                detail="El archivo supera el limite maximo permitido de 5 MB.",
            )
        chunks.append(chunk)

    raw_bytes = b"".join(chunks)
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="El archivo esta vacio.")

    if b"\x00" in raw_bytes[:2048]:
        raise HTTPException(
            status_code=400,
            detail="El archivo contiene datos binarios no validos para un CSV.",
        )

    try:
        validate_csv_bytes(raw_bytes)
    except InvalidCsvError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    safe_filename = _sanitize_filename(file.filename)
    upload_id = str(uuid.uuid4())
    store_upload_payload(upload_id, raw_bytes)
    async_result = analyze_incidents_csv_task.delay(upload_id, safe_filename, user_id=current_user.id)
    task_id = str(async_result.id)
    register_task_owner(task_id, owner_id=current_user.id, required_role="operator")
    return TaskAcceptedResponse(task_id=task_id, status="pending")


@router.get(
    "/results/export",
    response_model=None,
    summary="Descarga el ultimo analisis del usuario como CSV",
    responses={
        200: {
            "content": {"text/csv": {}},
            "description": "CSV con una fila por metrica (columnas metric,value).",
        },
        404: {
            "model": ErrorResponse,
            "description": "Todavia no se ha ejecutado ningun analisis para este usuario.",
        },
    },
)
async def export_last_result(current_user: CurrentUser) -> Response:
    last_result = get_last_result_shared(user_id=current_user.id)
    if last_result is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "No hay ningun analisis previo para exportar. "
                "Ejecuta POST /api/incidents/analyze primero."
            ),
        )

    csv_bytes = summary_to_csv_bytes(last_result)
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="results.csv"'},
    )
