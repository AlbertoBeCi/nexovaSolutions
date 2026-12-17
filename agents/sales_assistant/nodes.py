"""Nodos de una sola responsabilidad y transiciones del grafo comercial y operativo."""
from __future__ import annotations

import json
import re
import time
from contextvars import ContextVar, Token
from typing import Any, Callable, Literal

from openai import OpenAI
from qdrant_client import QdrantClient

from agents.memory.evaluator import (
    BUSINESS_LINE_LABELS,
    classify_user_decision,
    evaluate_memory_candidate,
    infer_business_line,
)
from agents.memory.store import MemoryStore
from agents.sales_assistant.state import AgentState
from agents.sales_assistant.tracing import build_trace_step, extract_chunk_sources
from agents.tools.mcp_client import (
    ToolResult,
    query_incidents_via_mcp,
    query_inventory_via_mcp,
)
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
    "in_progress": "En curso",
    "resolved": "Resuelta",
    "discarded": "Descartada",
}

_AUTH_TOKEN_CTX: ContextVar[str | None] = ContextVar("nexova_agent_auth_token", default=None)


def set_invocation_auth_token(token: str | None) -> Token[str | None]:
    """Almacena el JWT en contexto de ejecucion sin serializarlo en checkpoints."""
    return _AUTH_TOKEN_CTX.set(token)


def reset_invocation_auth_token(ctx_token: Token[str | None]) -> None:
    """Restaura el contexto de token tras completar la invocacion del grafo."""
    _AUTH_TOKEN_CTX.reset(ctx_token)


def get_invocation_auth_token() -> str | None:
    """Obtiene el JWT del contexto actual de ejecucion si existe."""
    return _AUTH_TOKEN_CTX.get()


_INCIDENT_ID_RE = re.compile(
    r"(?:ticket|incidencia|incidente|caso)\s*#?\s*(\d+)|#(\d+)",
    re.IGNORECASE,
)

_POLICY_DOC_KEYWORDS = (
    "politica",
    "política",
    "sla",
    "tarifa",
    "precio",
    "garantia",
    "garantía",
    "contrato",
    "descuento",
)

_TOOL_SYSTEM_PROMPT = """Eres un asistente operativo y de soporte interno de Nexova Solutions.
Responde en español, de forma directa y precisa, basándote EXCLUSIVAMENTE en los datos reales devueltos por la herramienta externa.

REGLAS OBLIGATORIAS:
1. Nunca inventes IDs, cantidades, títulos, sedes ni estados que no aparezcan en los datos de la herramienta.
2. Traduce siempre los estados crudos de incidencias al español:
   - open -> Abierta
   - in_progress -> En curso
   - resolved -> Resuelta
   - discarded -> Descartada
3. Si una lista de resultados viene vacía, indícalo con claridad sin inventar registros."""


def _detect_office(lowered: str) -> str | None:
    if "valencia" in lowered:
        return "Valencia"
    if "miami" in lowered:
        return "Miami"
    return None


def _detect_incident_branch(lowered: str) -> str | None:
    if "miami" in lowered:
        return "miami_office"
    if "valencia" in lowered and "operaciones" in lowered:
        return "valencia_operations"
    if "valencia" in lowered or "central" in lowered:
        return "central"
    if "remoto" in lowered or "remote" in lowered:
        return "remote"
    return None


def _extract_product_query(question: str) -> str | None:
    cleaned = re.sub(
        r"(¿|\?|\btenemos\b|\bhay\b|\bqueda\b|\bquedan\b|\bstock\b|\bde\b|\ben\b|"
        r"\bvalencia\b|\bmiami\b|\binventario\b|\balmacen\b|\balmacén\b|\bdisponible\b|"
        r"\bdisponibles\b|\bunidades\b|\bexistencias\b|\bcuanto\b|\bcuánto\b|"
        r"\bcuantos\b|\bcuántos\b|\bdel\b|\bla\b|\bel\b|\blos\b|\blas\b|\bun\b|\buna\b|"
        r"\bque\b|\bqué\b|\bproducto\b|\bproductos\b|\bactivo\b|\bactivos\b|"
        r"\barticulo\b|\bartículo\b|\barticulos\b|\bartículos\b|\bequipo\b|\bequipos\b|"
        r"\bmaterial\b|\bmostrar\b|\bdime\b|\blistar\b|\blista\b|\bcuales\b|\bcuáles\b|"
        r"\btodo\b|\btodos\b|\btoda\b|\btodas\b|\bactual\b|\bactuales\b)",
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
    if not id_match and (
        any(kw in lowered for kw in _POLICY_DOC_KEYWORDS)
        or evaluate_memory_candidate(question) is not None
    ):
        return "rag", {}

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
            elif "progreso" in lowered or "curso" in lowered:
                args["status"] = "in_progress"
            elif "resuelta" in lowered or "resuelto" in lowered or "resueltas" in lowered:
                args["status"] = "resolved"
            elif any(w in lowered for w in ("descartada", "descartado", "descartadas", "cerrada", "cerrado", "cerradas")):
                args["status"] = "discarded"
            branch = _detect_incident_branch(lowered)
            if branch:
                args["branch"] = branch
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


def route_after_receive(
    state: AgentState,
    *,
    has_memory: bool = False,
) -> Literal["classify_intent", "handle_memory_decision", "invalid_question"]:
    """Enruta a memoria/clasificacion si la pregunta es valida o a salida segura si esta vacia."""
    if state.get("is_valid_question"):
        return "handle_memory_decision" if has_memory else "classify_intent"
    return "invalid_question"


def make_memory_decision_node(
    memory_store: MemoryStore,
) -> Callable[[AgentState], dict[str, Any]]:
    """Clasifica explicitamente la decision del usuario si hay una propuesta pendiente."""

    def handle_memory_decision_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        thread_id = state.get("thread_id") or state.get("run_id") or "default"
        decided_by = state.get("user_id") or "anonymous"
        pending = memory_store.get_pending_proposal(thread_id)

        if pending is None:
            step = build_trace_step(
                node="handle_memory_decision",
                started_perf=started,
                summary="Sin propuestas de memoria pendientes en este hilo.",
                details={"memory_decision": "none", "continue_with_question": True},
            )
            return {
                "memory_decision": "none",
                "continue_after_memory_decision": True,
                "trace": [step],
            }

        result = classify_user_decision(state["question"], pending["proposed_content"])
        audit_record = memory_store.record_decision_and_consolidate(
            pending["id"],
            decision=result.decision,
            final_content=result.final_content,
            decided_by=decided_by,
            confidence=result.confidence,
        )

        if result.continue_with_question:
            next_question = result.follow_up_question or state["question"]
            step = build_trace_step(
                node="handle_memory_decision",
                started_perf=started,
                summary=f"Decision registrada ({audit_record['decision']}); continua con la consulta.",
                details={
                    "proposal_id": pending["id"],
                    "memory_decision": audit_record["decision"],
                    "continue_with_question": True,
                },
            )
            return {
                "question": next_question,
                "memory_decision": audit_record["decision"],
                "continue_after_memory_decision": True,
                "trace": [step],
            }

        line_label = BUSINESS_LINE_LABELS.get(pending["business_line"], pending["business_line"])
        if audit_record["decision"] == "approved":
            reply = f"Perfecto, he guardado esa regla en la memoria de {line_label}: \"{audit_record['final_content']}\""
        elif audit_record["decision"] == "edited":
            reply = f"Listo, he guardado tu versión editada en la memoria de {line_label}: \"{audit_record['final_content']}\""
        else:
            reply = "Entendido, he descartado la propuesta y no se ha guardado nada en memoria."

        step = build_trace_step(
            node="handle_memory_decision",
            started_perf=started,
            summary=f"Decision explicita registrada: {audit_record['decision']}.",
            details={
                "proposal_id": pending["id"],
                "memory_decision": audit_record["decision"],
                "consolidated_action": audit_record["consolidated_action"],
                "continue_with_question": False,
            },
        )
        return {
            "memory_decision": audit_record["decision"],
            "continue_after_memory_decision": False,
            "route": "memory_decision",
            "answer": reply,
            "trace": [step],
        }

    return handle_memory_decision_node


def route_after_memory_decision(state: AgentState) -> Literal["classify_intent", "end_memory_decision"]:
    """Continua al flujo normal o finaliza tras confirmar/rechazar una memoria."""
    if state.get("continue_after_memory_decision", True):
        return "classify_intent"
    return "end_memory_decision"


def make_self_evaluate_memory_node(
    memory_store: MemoryStore,
) -> Callable[[AgentState], dict[str, Any]]:
    """Auto-evalua la respuesta/turno y propone guardar memoria sin escribirla directo."""

    def self_evaluate_memory_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        thread_id = state.get("thread_id") or state.get("run_id") or "default"
        if memory_store.get_pending_proposal(thread_id) is not None:
            step = build_trace_step(
                node="self_evaluate_memory",
                started_perf=started,
                summary="Ya existe una propuesta pendiente en el hilo; no se genera otra.",
                details={"proposed": False, "reason": "pending_proposal_exists"},
            )
            return {
                "pending_memory_proposal": None,
                "trace": [step],
            }

        proposal = evaluate_memory_candidate(state.get("question", ""), state.get("answer", ""))

        if proposal is None:
            step = build_trace_step(
                node="self_evaluate_memory",
                started_perf=started,
                summary="El turno no contiene conocimiento reutilizable para proponer.",
                details={"proposed": False},
            )
            return {
                "pending_memory_proposal": None,
                "trace": [step],
            }

        saved = memory_store.save_pending_proposal(
            thread_id=thread_id,
            proposal=proposal,
            source_question=state.get("question", ""),
        )
        line_label = BUSINESS_LINE_LABELS.get(proposal.business_line, proposal.business_line)
        current_answer = state.get("answer") or ""
        prompt_suffix = (
            f"\n\n---\nHe detectado una regla útil para futuras sesiones ({line_label}):\n"
            f"\"{proposal.proposed_content}\"\n"
            "¿Quieres que recuerde esto para la próxima vez? "
            "(Responde sí, no, o indícame cómo prefieres editarlo)."
        )
        step = build_trace_step(
            node="self_evaluate_memory",
            started_perf=started,
            summary=f"Propuesta pendiente creada ({proposal.business_line}/{proposal.category}).",
            details={
                "proposed": True,
                "proposal_id": saved["id"],
                "business_line": proposal.business_line,
                "category": proposal.category,
            },
        )
        return {
            "pending_memory_proposal": saved,
            "answer": current_answer + prompt_suffix,
            "trace": [step],
        }

    return self_evaluate_memory_node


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


def make_incidents_tool_node(
    incidents_fn: ToolFn = query_incidents_via_mcp,
    *,
    auth_token: str | None = None,
    base_url: str | None = None,
    mcp_client_factory: Callable[..., Any] | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo que consulta el gestor de incidencias a traves del servidor MCP."""

    def incidents_tool_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        args = dict(state.get("tool_args") or {})
        token = get_invocation_auth_token() or auth_token
        extra_kwargs: dict[str, Any] = {}
        if mcp_client_factory is not None:
            extra_kwargs["client_factory"] = mcp_client_factory
        result = incidents_fn(
            **args,
            auth_token=token,
            base_url=base_url,
            **extra_kwargs,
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
    inventory_fn: ToolFn = query_inventory_via_mcp,
    *,
    auth_token: str | None = None,
    base_url: str | None = None,
    mcp_client_factory: Callable[..., Any] | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo que consulta el stock de inventario a traves del servidor MCP."""

    def inventory_tool_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        args = dict(state.get("tool_args") or {})
        token = get_invocation_auth_token() or auth_token
        extra_kwargs: dict[str, Any] = {}
        if mcp_client_factory is not None:
            extra_kwargs["client_factory"] = mcp_client_factory
        result = inventory_fn(
            **args,
            auth_token=token,
            base_url=base_url,
            **extra_kwargs,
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


_INCIDENT_PUBLIC_FIELDS = (
    "id",
    "title",
    "status",
    "category",
    "origin",
    "branch",
    "created_at",
    "updated_at",
)
_INVENTORY_PUBLIC_FIELDS = ("name", "sku", "category", "office", "current_stock")


def _sanitize_tool_data_for_llm(tool_name: str, data: Any) -> Any:
    """Proyecta solo campos permitidos y acota volumen antes de cruzar la frontera del LLM."""
    if tool_name == "incidents_tool":
        if isinstance(data, dict):
            if "id" in data:
                return {k: data.get(k) for k in _INCIDENT_PUBLIC_FIELDS if k in data}
            if isinstance(data.get("status"), dict):
                return {
                    dim: data[dim]
                    for dim in ("status", "category", "origin", "branch")
                    if isinstance(data.get(dim), dict)
                }
        if isinstance(data, list):
            return [
                {k: item.get(k) for k in _INCIDENT_PUBLIC_FIELDS if k in item}
                for item in data[:10]
                if isinstance(item, dict)
            ]
        return data
    if tool_name == "inventory_tool" and isinstance(data, dict):
        matches = data.get("matches") or []
        return {
            "matches": [
                {k: item.get(k) for k in _INVENTORY_PUBLIC_FIELDS if k in item}
                for item in matches[:15]
                if isinstance(item, dict)
            ],
            "total_products": data.get("total_products", len(matches)),
            "query": data.get("query"),
            "office": data.get("office"),
        }
    return data


def _format_tool_data_fallback(tool_name: str, data: Any) -> str:
    if tool_name == "incidents_tool":
        if isinstance(data, dict) and "id" in data:
            status_label = INCIDENT_STATUS_LABELS.get(str(data.get("status")), str(data.get("status", "Desconocido")))
            return (
                f"Ticket #{data.get('id')}: \"{data.get('title', 'Sin titulo')}\" — "
                f"Estado: {status_label} (Sede: {data.get('branch', '?')}, "
                f"Categoría: {data.get('category', '?')})."
            )
        if isinstance(data, dict) and isinstance(data.get("status"), dict):
            total = sum(int(v) for v in data["status"].values())
            desglose = ", ".join(
                f"{INCIDENT_STATUS_LABELS.get(k, k)}: {v}"
                for k, v in data["status"].items()
            )
            return f"Resumen actual de incidencias ({total} en total): {desglose}."
        if isinstance(data, list):
            if not data:
                return "No hay incidencias que coincidan con los filtros consultados."
            return f"Se encontraron {len(data)} incidencias en el gestor."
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
    memory_store: MemoryStore | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo que redacta la respuesta en espanol usando exclusivamente el resultado de la tool."""

    def generate_from_tool_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        tool_name = state.get("tool_name", "tool")
        tool_result = state.get("tool_result") or {}
        raw_data = tool_result.get("data")
        safe_data = _sanitize_tool_data_for_llm(tool_name, raw_data)
        memories = (
            memory_store.retrieve_memories(
                state["question"],
                business_line=infer_business_line(state["question"]),
            )
            if memory_store is not None
            else []
        )

        if tool_answer_fn is not None:
            sanitized_result = {**tool_result, "data": safe_data}
            answer = tool_answer_fn(state["question"], tool_name, sanitized_result)
        else:
            memory_block = ""
            if memories:
                formatted_mem = "\n".join(f"- {m['content']}" for m in memories)
                memory_block = f"\nMemoria operativa aprobada relevante:\n{formatted_mem}\n"
            prompt = (
                f"Herramienta consultada: {tool_name}\n"
                f"Datos vivos devueltos (JSON):\n{json.dumps(safe_data, ensure_ascii=False, indent=2)}\n"
                f"{memory_block}\n"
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
                answer = _format_tool_data_fallback(tool_name, safe_data)

        step = build_trace_step(
            node="generate_from_tool",
            started_perf=started,
            summary=f"Respuesta generada a partir de {tool_name}.",
            details={
                "route": "tool_answer",
                "tool_name": tool_name,
                "memory_count": len(memories),
                "answer_length": len(answer),
            },
        )
        return {
            "route": "tool_answer",
            "memory_context": memories,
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
    memory_store: MemoryStore | None = None,
) -> Callable[[AgentState], dict[str, Any]]:
    """Crea el nodo encargado unicamente de generar la respuesta usando el contexto y memoria."""

    def generate_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = list(state.get("retrieved_chunks") or [])
        memories = (
            memory_store.retrieve_memories(
                state["question"],
                business_line=infer_business_line(state["question"]),
            )
            if memory_store is not None
            else []
        )
        for idx, mem in enumerate(memories):
            chunks.append(
                {
                    "source_document": f"memory:{mem['business_line']}",
                    "section": mem["category"],
                    "chunk_index": idx,
                    "text": f"[Memoria operativa aprobada] {mem['content']}",
                }
            )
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
                "memory_count": len(memories),
                "answer_length": len(answer),
            },
        )
        return {
            "route": "generate",
            "memory_context": memories,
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
