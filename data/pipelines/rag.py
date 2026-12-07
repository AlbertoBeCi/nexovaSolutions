"""Fase 2 del RAG de Nexova: recuperacion filtrada por umbral y generacion comercial.

Expone:
- `retrieve(query, *, k=5, min_score=DEFAULT_MIN_SCORE)`: busca en Qdrant y filtra por score.
- `generate_answer(question, context)`: genera respuesta con voz de vendedor/SDR de Nexova.
- `query(question)`: punto de entrada unico que compone `retrieve()` + `generate_answer()`.
"""
from __future__ import annotations

import logging
from typing import Any

from openai import OpenAI
from qdrant_client import QdrantClient

from data.process.rag import (
    COLLECTION_NAME,
    embed,
    get_generation_model,
    get_llm_client,
    get_qdrant_client,
)

logger = logging.getLogger("nexova.rag")

DEFAULT_MIN_SCORE = 0.25

INSUFFICIENT_CONTEXT_ANSWER = (
    "No tengo información suficiente en nuestra base de conocimiento comercial para responder "
    "con precisión a esa consulta. Para confirmar condiciones o excepciones específicas, "
    "escala la consulta con Marcos Ibáñez o un account manager senior de Nexova."
)

SYSTEM_PROMPT = """Eres un asistente comercial experto de Nexova Solutions que apoya a SDRs y account managers durante llamadas con prospectos.

Responde siempre en español, con tono seguro, claro, profesional y orientado a cerrar, basándote EXCLUSIVAMENTE en el contexto recuperado que se te entrega.

REGLAS OBLIGATORIAS DE NEGOCIO:
1. FIDELIDAD ESTRICTA: Ningún porcentaje, monto, tarifa, plazo o número de candidatos puede diferir de lo que aparece literalmente en el contexto recuperado.
2. SIN DESCUENTOS SOBRE EL 22%: Nunca ofrezcas ni apruebes un descuento sobre la tarifa estándar del 22%. Si el prospecto pide rebaja o descuento (por ejemplo al 15%), indica claramente que no puedes autorizar descuentos y que esa condición requiere aprobación explícita de Marcos Ibáñez.
3. PROMEDIOS VS GARANTÍAS: Los tiempos de entrega (5, 6 u 8 semanas) deben presentarse SIEMPRE como promedios orientativos basados en búsquedas anteriores, nunca como una garantía contractual, salvo la garantía de reemplazo gratuito de 6 meses en headhunting que sí es contractual.
4. TRANSPARENCIA CON COMPETENCIA: Si preguntan por clientes de la competencia, comunica con total transparencia que Nexova no toma búsquedas simultáneas con conflicto directo de interés en el mismo proceso, aunque sí puede haber trabajado con competidores en el pasado.
5. SIN INVENTAR: Si el contexto no cubre la pregunta o una condición solicitada, indícalo con honestidad sin inventar cifras ni políticas."""


def retrieve(
    query_text: str,
    *,
    k: int = 5,
    min_score: float = DEFAULT_MIN_SCORE,
    client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
) -> list[dict[str, Any]]:
    """Embebe `query_text`, consulta Qdrant y devuelve payloads con `score >= min_score`."""
    query_vector = embed(query_text, client=embedding_client)
    qdrant = client or get_qdrant_client()

    response = qdrant.query_points(
        collection_name=COLLECTION_NAME,
        query=query_vector,
        limit=k,
        with_payload=True,
    )
    points = getattr(response, "points", response)

    results: list[dict[str, Any]] = []
    for point in points:
        score = float(getattr(point, "score", 0.0))
        payload = dict(getattr(point, "payload", None) or {})
        logger.info(
            "rag_retrieve_candidate doc=%s section=%s score=%.4f kept=%s",
            payload.get("source_document", "?"),
            payload.get("section", "?"),
            score,
            score >= min_score,
        )
        if score >= min_score and payload:
            results.append(payload)
    return results


def generate_answer(
    question: str,
    context: list[dict[str, Any]],
    *,
    llm_client: OpenAI | None = None,
) -> str:
    """Genera la respuesta comercial usando unicamente `context` y el modelo de generacion."""
    if not context:
        return INSUFFICIENT_CONTEXT_ANSWER

    formatted_blocks = []
    for idx, chunk in enumerate(context, start=1):
        source = chunk.get("source_document", "desconocido")
        section = chunk.get("section", "general")
        body = chunk.get("text", "")
        formatted_blocks.append(f"[Fuente {idx}: {source} | {section}]\n{body}")

    context_text = "\n\n---\n\n".join(formatted_blocks)
    user_prompt = (
        f"Contexto recuperado de la base de conocimiento de Nexova:\n\n{context_text}\n\n"
        f"Pregunta del SDR / prospecto:\n{question.strip()}\n\n"
        "Responde de forma directa, persuasiva y 100% fiel a los datos del contexto:"
    )

    llm = llm_client or get_llm_client()
    completion = llm.chat.completions.create(
        model=get_generation_model(),
        temperature=0.1,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    )
    content = (completion.choices[0].message.content or "").strip()
    return content or INSUFFICIENT_CONTEXT_ANSWER


def query(
    question: str,
    *,
    k: int = 5,
    min_score: float = DEFAULT_MIN_SCORE,
    qdrant_client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
    llm_client: OpenAI | None = None,
) -> str:
    """Orquesta `retrieve()` + `generate_answer()` como punto de entrada unico."""
    context = retrieve(
        question,
        k=k,
        min_score=min_score,
        client=qdrant_client,
        embedding_client=embedding_client,
    )
    return generate_answer(question, context, llm_client=llm_client)
