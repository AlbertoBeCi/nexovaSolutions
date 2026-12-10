# Plantilla reutilizable: Agente LangGraph sobre un RAG existente

Usa esta plantilla cuando ya tengas un RAG funcionando (`retrieve()` + `generate_answer()`) y necesites sacarlo de la "caja negra" para convertirlo en un grafo explícito, trazable y testeable nodo por nodo con **LangGraph**.

---

## 1. Requisitos previos del RAG

Tu pipeline RAG existente debe exponer dos funciones separadas (no un monolito único):

1. `retrieve(query_text: str, *, k: int = 5, min_score: float = ...) -> list[dict]` — embebe la consulta, busca en el vector store, filtra por umbral mínimo y devuelve los payloads supervivientes.
2. `generate_answer(question: str, context: list[dict], ...) -> str` — arma el prompt con `context` y llama al LLM de generación.
3. Una constante segura de fallback (ej. `INSUFFICIENT_CONTEXT_ANSWER`) para cuando `retrieve()` devuelva `[]`.

---

## 2. Estructura de carpetas recomendada

```text
agents/<DOMINIO>/
├─ __init__.py     # Exporta AgentState, build_<DOMINIO>_graph, run_agent
├─ state.py        # TypedDict del estado y TraceStep
├─ tracing.py      # Logger estructurado + persistencia JSONL por corrida
├─ nodes.py        # Nodos de una sola responsabilidad + enrutamiento condicional
├─ graph.py        # StateGraph compilado + run_agent()
└─ README.es.md    # Diagrama y guía rápida del agente
```

---

## 3. Flujo base y puntos de extensión (Parte 2)

```mermaid
flowchart LR
    START([START]) --> receive[receive_question]
    receive -->|is_valid = true| retrieve[retrieve]
    receive -->|is_valid = false| invalid[invalid_question]
    retrieve -->|has_context = true| generate[generate]
    retrieve -->|has_context = false| fallback[fallback]
    invalid --> END([END])
    generate --> END
    fallback --> END
```

**Cómo extenderlo en el futuro sin romper la base:**
- **Re-ranking o filtrado extra:** añade un nodo `rerank` entre `retrieve` y `route_after_retrieve`.
- **Validación de respuesta / guardrails:** añade un nodo `validate_answer` después de `generate` con arista condicional hacia `fallback` si incumple reglas de negocio.
- **Herramientas o memoria:** añade campos al `AgentState` y nuevos nodos con aristas condicionales desde un nodo `classify` o `router` inicial.

---

## 4. Bloques de código plantilla

Sustituye `<DOMINIO>`, `<FALLBACK_MSG>` y `<RAG_MODULE>` por los de tu proyecto.

### `state.py`
```python
from __future__ import annotations
import operator
from typing import Annotated, Any, Literal, TypedDict

class TraceStep(TypedDict):
    node: str
    started_at: str
    duration_ms: float
    summary: str
    details: dict[str, Any]

class AgentState(TypedDict, total=False):
    run_id: str
    question: str
    retrieved_chunks: list[dict[str, Any]]
    has_context: bool
    route: Literal["generate", "fallback"]
    answer: str
    trace: Annotated[list[TraceStep], operator.add]
```

### `nodes.py`
```python
from __future__ import annotations
import time
from typing import Any, Callable, Literal
from agents.<DOMINIO>.state import AgentState
from agents.<DOMINIO>.tracing import build_trace_step, extract_chunk_sources
from <RAG_MODULE> import DEFAULT_MIN_SCORE, INSUFFICIENT_CONTEXT_ANSWER, generate_answer, retrieve

def make_retrieve_node(retrieve_fn=retrieve, *, k: int = 5, min_score: float = DEFAULT_MIN_SCORE, **deps):
    def retrieve_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = retrieve_fn(state["question"], k=k, min_score=min_score, **deps)
        has_context = len(chunks) > 0
        step = build_trace_step(
            node="retrieve",
            started_perf=started,
            summary=f"Recuperados {len(chunks)} chunks.",
            details={"chunk_count": len(chunks), "has_context": has_context, "sources": extract_chunk_sources(chunks)},
        )
        return {"retrieved_chunks": chunks, "has_context": has_context, "trace": [step]}
    return retrieve_node

def route_after_retrieve(state: AgentState) -> Literal["generate", "fallback"]:
    return "generate" if (state.get("has_context") and state.get("retrieved_chunks")) else "fallback"

def make_generate_node(generate_fn=generate_answer, **deps):
    def generate_node(state: AgentState) -> dict[str, Any]:
        started = time.perf_counter()
        chunks = state.get("retrieved_chunks") or []
        answer = generate_fn(state["question"], chunks, **deps)
        step = build_trace_step(
            node="generate",
            started_perf=started,
            summary=f"Respuesta generada con {len(chunks)} chunks.",
            details={"route": "generate", "chunk_count": len(chunks)},
        )
        return {"route": "generate", "answer": answer, "trace": [step]}
    return generate_node

def fallback_node(state: AgentState) -> dict[str, Any]:
    started = time.perf_counter()
    step = build_trace_step(
        node="fallback",
        started_perf=started,
        summary="Sin contexto suficiente; devuelta respuesta segura.",
        details={"route": "fallback", "llm_called": False},
    )
    return {"route": "fallback", "answer": INSUFFICIENT_CONTEXT_ANSWER, "trace": [step]}
```

### `graph.py`
```python
from __future__ import annotations
from uuid import uuid4
from langgraph.graph import END, START, StateGraph
from agents.<DOMINIO>.nodes import fallback_node, make_generate_node, make_retrieve_node, route_after_retrieve
from agents.<DOMINIO>.state import AgentState
from agents.<DOMINIO>.tracing import logger, persist_trace

def build_graph(*, retrieve_fn=None, generate_fn=None, **kwargs):
    graph = StateGraph(AgentState)
    graph.add_node("retrieve", make_retrieve_node(*( [retrieve_fn] if retrieve_fn else [] ), **kwargs))
    graph.add_node("generate", make_generate_node(*( [generate_fn] if generate_fn else [] )))
    graph.add_node("fallback", fallback_node)
    graph.add_edge(START, "retrieve")
    graph.add_conditional_edges("retrieve", route_after_retrieve, {"generate": "generate", "fallback": "fallback"})
    graph.add_edge("generate", END)
    graph.add_edge("fallback", END)
    return graph.compile()

def run_agent(question: str, *, graph=None, persist: bool = True, trace_path=None, **kwargs) -> AgentState:
    cleaned = question.strip()
    if not cleaned:
        raise ValueError("La pregunta no puede estar vacia.")
    compiled = graph or build_graph(**kwargs)
    final_state: AgentState = compiled.invoke({
        "run_id": uuid4().hex[:12],
        "question": cleaned,
        "retrieved_chunks": [],
        "has_context": False,
        "trace": [],
    })
    logger.info("agent_run_completed run_id=%s route=%s steps=%d", final_state.get("run_id"), final_state.get("route"), len(final_state.get("trace") or []))
    if persist:
        persist_trace(final_state, trace_path=trace_path)
    return final_state
```

---

## 5. Checklist de adopción rápida

- [ ] Instalar `langgraph` con `uv add --directory <servicio> langgraph` (nunca `pip install`).
- [ ] Verificar que `retrieve()` y `generate_answer()` no se duplican: el grafo solo orquesta.
- [ ] Compilar el grafo con `MemorySaver` (`checkpointer=...`) y pasar `thread_id` en `invoke()` para inspeccionar checkpoints.
- [ ] Ignorar en `.gitignore` el archivo local de trazas (`data/eval/agent_traces.jsonl`).
- [ ] Conectar el endpoint HTTP a `run_agent()` manteniendo el contrato público sin filtrar chunks crudos ni trazas al cliente.
- [ ] Añadir `agents/<DOMINIO>/` al `Dockerfile` del servicio si el backend se empaqueta en contenedor.
- [ ] Escribir pruebas unitarias + evals en `tests/pipelines/` sobre el trace JSONL para:
  - cada nodo por separado (`receive_question`, `retrieve`, `generate`, `fallback`, `invalid_question`),
  - las transiciones condicionales (`route_after_receive`, `route_after_retrieve`),
  - la rama `generate` con anclaje real al dominio,
  - la rama `fallback` e `invalid_question` (el LLM **no** se llama),
  - el historial de checkpoints y la persistencia JSONL.
