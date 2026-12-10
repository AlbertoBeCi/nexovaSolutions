"""Nodos de una sola responsabilidad y transiciones del grafo comercial y operativo."""
from __future__ import annotations

import json
import re
import time
from typing import Any, Callable, Literal

from langchain_core.runnables import RunnableConfig
from openai import OpenAI
from qdrant_client import QdrantClient

from agents.sales_assistant.state import AgentState
from agents.sales_assistant.tracing import build_trace_step, extract_chunk_sources
from agents.tools.incidents_tool import ToolResult, query_incidents
from agents.tools.inventory_tool import query_inventory
from data.pipelines.rag import (
    DEFAULT_MIN_SCORE,
    INSUFFICIENT_CONTEXT_ANSWER,
    generate_answer,
    retrieve,
)
from data.process.rag import get_generation_model, get_llm_client

RetrieveFn = Callable[..., list[dict[str, Any]]]
GenerateFn = Callable[..., str]
ClassifierFn = Callable[[str], tuple[Literal["rag", "incidents_tool", "inventory_tool"], dict[str, Any]]]
ToolFn = Callable[..., ToolResult]
ToolAnswerFn = Callable[[str, str, dict[str, Any]], str]

INVALID_QUESTION_ANSWER = (
    "Por favor, escribe una pregunta comercial válida de al menos 2 caracteres para poder ayudarte."
)

INCIDENT_STATUS_LABELS: dict[str, str] = {
    "open": "Abierta",
    "in_progress": "En progreso",
    "resolved": "Resuelta",
    "closed": "Cerrada",
}

_INCIDENT_ID_RE = re.compile(
    r"(?:ticket|incidencia|incidente|caso)\s*#?\s*(\d+)|#(\d+)",
    re.IGNORECASE,
)

_TOOL_SYSTEM_PROMPT = """Eres un asistente operativo y de soporte interno de Nexova Solutions.
Responde en español, de forma directa y precisa, basándote EXCLUSIVAMENTE en los datos reales devueltos por la herramienta externa.

REGLAS OBLIGATORIAS:
1. Nunca inventes IDs, cantidades, títulos, sedes ni estados que no aparezcan en los datos de la herramienta.
2. Traduce siempre los estados crudos de incidencias al español:
   - open -> Abierta
   - in_progress -> En progreso
   - resolved -> Resuelta
   - closed -> Cerrada
3. Si una lista de resultados viene vacía, indícalo con claridad sin inventar registros."""


def _detect_office(lowered: str) -> str | None:
    if "valencia" in lowered:
        return "Valencia"
    if "miami" in lowered:
        return "Miami"
    return None


def _extract_product_query(question: str) -> str | None:
    cleaned = re.sub(
        r"(¿|\?|\btenemos\b|\bhay\b|\bqueda\b|\bquedan\b|\bstock\b|\bde\b|\ben\b|"
        r"\bvalencia\b|\bmiami\b|\binventario\b|\balmacen\b|\balmacén\b|\bdisponible\b|"
        r"\bdisponibles\b|\bunidades\b|\bexistencias\b|\bcuanto\b|\bcuánto\b|"
        r"\bcuantos\b|\bcuántos\b|\bdel\b|\bla\b|\bel\b|\blos\b|\blas\b|\bun\b|\buna\b)",
        " ",
        question,
        flags=re.IGNORECASE,
    )
    normalized = " ".join(cleaned.split()).strip(" .,;:")
    return normalized or None


def classify_intent_heuristic(
    question: str,
) -> tuple[Literal["rag", "incidents_tool", "inventory_tool"], dict[str, Any]]:
    """Clasifica autonomamente si la consulta requiere RAG, tool de incidentes o inventario."""
    lowered = question.lower()
    office = _detect_office(lowered)

    id_match = _INCIDENT_ID_RE.search(question)
    incident_keywords = ("ticket", "incidencia", "incidente", "incidencias", "incidentes")
    if id_match or any(kw in lowered for kw in incident_keywords):
        args: dict[str, Any] = {}
        if id_match:
            raw_id = id_match.group(1) or id_match.group(2)
            args["incident_id"] = int(raw_id)
        else:
            if any(w in lowered for w in ("resumen", "totales", "cuantas", "cuántas", "summary")):
                args["summary"] = True
            if "abierta" in lowered or "abierto" in lowered or "abiertas" in lowered:
                args["status"] = "open"
            elif "progreso" in lowered:
                args["status"] = "in_progress"
            elif "resuelta" in lowered or "resuelto" in lowered or "resueltas" in lowered:
                args["status"] = "resolved"
            elif "cerrada" in lowered or "cerrado" in lowered or "cerradas" in lowered:
                args["status"] = "closed"
            if office:
                args["branch"] = office
        return "incidents_tool", args

    inventory_keywords = (
        "stock",
        "inventario",
        "almacen",
        "almacén",
        "existencias",
        "sku",
        "portatil",
        "portátil",
        "laptop",
        "macbook",
        "monitor",
        "teclado",
        "silla",
    )
    if any(kw in lowered for kw in inventory_keywords):
        inv_args: dict[str, Any] = {}
        if office:
            inv_args["office"] = office
        product_query = _extract_product_query(question)
        if product_query:
            inv_args["product_query"] = product_query
        return "inventory_tool", inv_args

    return "rag", {}


def receive_question_node(state: AgentState) -> dict[str, Any]:
    """Nodo de entrada: normaliza la pregunta y valida que tenga contenido util."""
    started = time.perf_counter()
    cleaned = (state.get("question") or "").strip()
    is_valid = len(cleaned) >= 2
    step = build_trace_step(
        node="receive_question",
        started_perf=started,
        summary="Pregunta recibida y validada." if is_valid else "Pregunta vacia o demasiado corta.",
        details={
            "is_valid_question": is_valid,
            "question_length": len(cleaned),
        },
    )
    return {
        "question": cleaned,
        "is_valid_question": is_valid,
        "trace": [step],
    }


def route_after_receive(state: AgentState) -> Literal["classify_intent", "invalid_question"]:
    """Enruta a clasificacion si la pregunta es valida o a salida segura si esta vacia."""
    if state.get("is_valid_question"):
        return "classify_intent"
    return "invalid_question"


def invalid_question_node(state: AgentState) -> dict[str, Any]:
    """Nodo terminal cuando la pregunta llega vacia o invalida, sin invocar Qdrant, tools ni LLM."""
    started = time.perf_counter()
    step = build_trace_step(
        node="invalid_question",
        started_perf=started,
        summary="Pregunta invalida; devuelto aviso claro sin ejecutar RAG, tools ni LLM.",
        details={
            "route": "invalid_question",
            "retrieve_called": False,
            "llm_called": False,
        },
    )
    return {
        "route": "invalid_question",
        "answer": INVALID_QUESTION_ANSWER,
        "trace": [step],
    }


def make_classify_intent_node(
    classifier_fn: ClassifierFn | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo que decide autonomamente entre RAG, tool de incidentes o inventario."""
    active_classifier = classifier_fn or classify_intent_heuristic

    def classify_intent_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        intent, tool_args = active_classifier(state["question"])
        step = build_trace_step(
            node="classify_intent",
            started_perf=started,
            summary=f"Intencion clasificada como '{intent}'.",
            details={
                "intent": intent,
                "tool_args": tool_args,
            },
        )
        return {
            "intent": intent,
            "tool_args": tool_args,
            "trace": [step],
        }

    return classify_intent_node


def route_after_classify(
    state: AgentState,
) -> Literal["retrieve", "incidents_tool", "inventory_tool"]:
    """Dirige la ejecucion hacia el RAG o hacia la herramienta externa correspondiente."""
    intent = state.get("intent", "rag")
    if intent == "incidents_tool":
        return "incidents_tool"
    if intent == "inventory_tool":
        return "inventory_tool"
    return "retrieve"


def _extract_auth_token(config: RunnableConfig | None, fallback_token: str | None) -> str | None:
    if config and isinstance(config, dict):
        configurable = config.get("configurable") or {}
        if isinstance(configurable, dict) and configurable.get("auth_token"):
            return str(configurable["auth_token"])
    return fallback_token


def make_incidents_tool_node(
    incidents_fn: ToolFn = query_incidents,
    *,
    auth_token: str | None = None,
    base_url: str | None = None,
    client: Any | None = None,
) -> Callable[[AgentState, RunnableConfig], dict[str, Any]]:
    """Crea el nodo que consulta en tiempo real el gestor de incidencias."""

    def incidents_tool_node(state: AgentState, config: RunnableConfig | None = None) -> dict[str, Any]:
        started = time.perf_counter()
        args = dict(state.get("tool_args") or {})
        token = _extract_auth_token(config, auth_token)
        result = incidents_fn(
            **args,
            auth_token=token,
            base_url=base_url,
            client=client,
        )
        ok = bool(result.get("ok"))
        error_msg = str(result.get("error_message") or "")
        step = build_trace_step(
            node="incidents_tool",
            started_perf=started,
            summary="Consulta a incidentes exitosa." if ok else f"Fallo en incidentes: {result.get('error_type', 'error')}.",
            details={
                "tool_name": "incidents_tool",
                "tool_ok": ok,
                "status_code": result.get("status_code"),
                "error_type": result.get("error_type"),
                "args": args,
            },
        )
        return {
            "tool_name": "incidents_tool",
            "tool_result": dict(result),
            "tool_ok": ok,
            "tool_error": error_msg,
            "trace": [step],
        }

    return incidents_tool_node


def make_inventory_tool_node(
    inventory_fn: ToolFn = query_inventory,
    *,
    auth_token: str | None = None,
    base_url: str | None = None,
    client: Any | None = None,
) -> Callable[[AgentState, RunnableConfig], dict[str, Any]]:
    """Crea el nodo que consulta en tiempo real el stock de inventario."""

    def inventory_tool_node(state: AgentState, config: RunnableConfig | None = None) -> dict[str, Any]:
        started = time.perf_counter()
        args = dict(state.get("tool_args") or {})
        token = _extract_auth_token(config, auth_token)
        result = inventory_fn(
            **args,
            auth_token=token,
            base_url=base_url,
            client=client,
        )
        ok = bool(result.get("ok"))
        error_msg = str(result.get("error_message") or "")
        step = build_trace_step(
            node="inventory_tool",
            started_perf=started,
            summary="Consulta a inventario exitosa." if ok else f"Fallo en inventario: {result.get('error_type', 'error')}.",
            details={
                "tool_name": "inventory_tool",
                "tool_ok": ok,
                "status_code": result.get("status_code"),
                "error_type": result.get("error_type"),
                "args": args,
            },
        )
        return {
            "tool_name": "inventory_tool",
            "tool_result": dict(result),
            "tool_ok": ok,
            "tool_error": error_msg,
            "trace": [step],
        }

    return inventory_tool_node


def route_after_tool(
    state: AgentState,
) -> Literal["generate_from_tool", "tool_error_recovery"]:
    """Enruta a generacion con el resultado de la tool o a recuperacion explicita ante fallo."""
    if state.get("tool_ok"):
        return "generate_from_tool"
    return "tool_error_recovery"


def _format_tool_data_fallback(tool_name: str, data: Any) -> str:
    if tool_name == "incidents_tool":
        if isinstance(data, dict) and "id" in data:
            status_label = INCIDENT_STATUS_LABELS.get(str(data.get("status")), str(data.get("status", "Desconocido")))
            return (
                f"Ticket #{data.get('id')}: \"{data.get('title', 'Sin titulo')}\" — "
                f"Estado: {status_label} (Sede: {data.get('branch', '?')}, "
                f"Categoría: {data.get('category', '?')})."
            )
        if isinstance(data, dict) and "total" in data:
            return f"Resumen actual de incidencias: {data.get('total')} registradas en total."
        if isinstance(data, list):
            if not data:
                return "No hay incidencias que coincidan con los filtros consultados."
            return f"Se encontraron {len(data)} incidencias activas en el gestor."
    if tool_name == "inventory_tool" and isinstance(data, dict):
        matches = data.get("matches") or []
        if not matches:
            return "No se encontraron productos con ese criterio en el inventario actual."
        lines = [
            f"- {m.get('name')} (SKU {m.get('sku')}, {m.get('office')}): {m.get('current_stock')} uds."
            for m in matches[:5]
        ]
        return "Stock actual consultado en inventario:\n" + "\n".join(lines)
    return "Consulta completada sobre el servicio operativo de Nexova."


def make_generate_from_tool_node(
    tool_answer_fn: ToolAnswerFn | None = None,
    *,
    llm_client: OpenAI | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo que redacta la respuesta en espanol usando exclusivamente el resultado de la tool."""

    def generate_from_tool_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        tool_name = state.get("tool_name", "tool")
        tool_result = state.get("tool_result") or {}
        data = tool_result.get("data")

        if tool_answer_fn is not None:
            answer = tool_answer_fn(state["question"], tool_name, tool_result)
        else:
            prompt = (
                f"Herramienta consultada: {tool_name}\n"
                f"Datos vivos devueltos (JSON):\n{json.dumps(data, ensure_ascii=False, indent=2)}\n\n"
                f"Pregunta del usuario:\n{state['question']}\n\n"
                "Redacta una respuesta clara y fiel exclusivamente a los datos anteriores:"
            )
            try:
                llm = llm_client or get_llm_client()
                completion = llm.chat.completions.create(
                    model=get_generation_model(),
                    temperature=0.1,
                    messages=[
                        {"role": "system", "content": _TOOL_SYSTEM_PROMPT},
                        {"role": "user", "content": prompt},
                    ],
                )
                answer = (completion.choices[0].message.content or "").strip()
            except Exception:
                answer = ""
            if not answer:
                answer = _format_tool_data_fallback(tool_name, data)

        step = build_trace_step(
            node="generate_from_tool",
            started_perf=started,
            summary=f"Respuesta generada a partir de {tool_name}.",
            details={
                "route": "tool_answer",
                "tool_name": tool_name,
                "answer_length": len(answer),
            },
        )
        return {
            "route": "tool_answer",
            "answer": answer,
            "trace": [step],
        }

    return generate_from_tool_node


def tool_error_recovery_node(state: AgentState) -> dict[str, Any]:
    """Ruta explicita de recuperacion cuando una tool falla, da timeout o no hay servicio."""
    started = time.perf_counter()
    tool_name = state.get("tool_name", "tool")
    tool_result = state.get("tool_result") or {}
    error_type = str(tool_result.get("error_type") or "unknown")
    detail = state.get("tool_error") or "No fue posible consultar el servicio operativo en este momento."

    answer = (
        f"No pude obtener los datos en tiempo real ({detail}) "
        "Por favor, verifica que el servicio correspondiente esté disponible o intenta nuevamente en unos instantes."
    )
    step = build_trace_step(
        node="tool_error_recovery",
        started_perf=started,
        summary=f"Recuperacion ejecutada tras fallo '{error_type}' en {tool_name}.",
        details={
            "route": "tool_error_recovery",
            "tool_name": tool_name,
            "error_type": error_type,
            "llm_called": False,
        },
    )
    return {
        "route": "tool_error_recovery",
        "answer": answer,
        "trace": [step],
    }


def make_retrieve_node(
    retrieve_fn: RetrieveFn = retrieve,
    *,
    k: int = 5,
    min_score: float = DEFAULT_MIN_SCORE,
    client: QdrantClient | None = None,
    embedding_client: OpenAI | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo encargado unicamente de recuperar chunks relevantes del RAG."""

    def retrieve_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = retrieve_fn(
            state["question"],
            k=k,
            min_score=min_score,
            client=client,
            embedding_client=embedding_client,
        )
        has_context = len(chunks) > 0
        sources = extract_chunk_sources(chunks)
        step = build_trace_step(
            node="retrieve",
            started_perf=started,
            summary=f"Recuperados {len(chunks)} chunks con min_score={min_score}.",
            details={
                "k": k,
                "min_score": min_score,
                "chunk_count": len(chunks),
                "has_context": has_context,
                "sources": sources,
            },
        )
        return {
            "retrieved_chunks": chunks,
            "has_context": has_context,
            "trace": [step],
        }

    return retrieve_node


def route_after_retrieve(state: AgentState) -> Literal["generate", "fallback"]:
    """Decide la transicion tras `retrieve`: generar respuesta o responder sin contexto."""
    if state.get("has_context") and state.get("retrieved_chunks"):
        return "generate"
    return "fallback"


def make_generate_node(
    generate_fn: GenerateFn = generate_answer,
    *,
    llm_client: OpenAI | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo encargado unicamente de generar la respuesta usando el contexto."""

    def generate_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        answer = generate_fn(
            state["question"],
            chunks,
            llm_client=llm_client,
        )
        step = build_trace_step(
            node="generate",
            started_perf=started,
            summary=f"Respuesta generada a partir de {len(chunks)} chunks.",
            details={
                "route": "generate",
                "chunk_count": len(chunks),
                "answer_length": len(answer),
            },
        )
        return {
            "route": "generate",
            "answer": answer,
            "trace": [step],
        }

    return generate_node


def fallback_node(state: AgentState) -> dict[str, Any]:
    """Nodo determinista cuando ningun chunk supera `min_score`: evita llamar al LLM."""
    started = time.perf_counter()
    step = build_trace_step(
        node="fallback",
        started_perf=started,
        summary="Sin contexto suficiente por encima del umbral; devuelta respuesta segura.",
        details={
            "route": "fallback",
            "llm_called": False,
            "reason": "no_chunks_above_min_score",
        },
    )
    return {
        "route": "fallback",
        "answer": INSUFFICIENT_CONTEXT_ANSWER,
        "trace": [step],
    }
