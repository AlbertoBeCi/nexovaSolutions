# 🕸️ Agente Base con LangGraph: Sacar el RAG de la Caja Negra

**Idea principal:** antes teníamos una función `query()` que recibía una pregunta y devolvía una respuesta sin explicar qué pasó por dentro. Con **LangGraph**, convertimos ese flujo en un **grafo explícito** donde cada paso es un nodo con una sola responsabilidad, las decisiones se ven en el código y cada ejecución deja una **traza completa**.

---

## 🤔 ¿Por qué no basta con `query()`?

En el Hito 7 construimos dos piezas muy limpias en `data/pipelines/rag.py`:
- `retrieve()`: busca en Qdrant y filtra por `min_score = 0.25`.
- `generate_answer()`: arma el prompt comercial de Nexova y llama al LLM.

Funcionaban bien, pero vistas desde fuera eran una **caja negra**:
- ¿Encontró chunks relevantes o estaba improvisando?
- ¿Qué documentos consultó exactamente?
- ¿Cuánto tardó cada paso?
- ¿Por qué eligió responder o decir "no tengo información"?

En producción, si no puedes ver **por qué** el agente respondió lo que respondió, no puedes confiar en él ni extenderlo en la Parte 2.

---

## 🧩 Los 4 bloques de LangGraph

| Pieza | Qué es | En nuestro agente |
| --- | --- | --- |
| **Estado (`AgentState`)** | La "carpeta compartida" que viaja de nodo en nodo (`TypedDict`). | Guarda `run_id`, `question`, `is_valid_question`, `retrieved_chunks`, `has_context`, `route`, `answer` y `trace`. |
| **Nodos** | Funciones pequeñas con **una sola responsabilidad** que leen el estado y devuelven solo los campos que actualizan. | `receive_question`, `invalid_question`, `retrieve`, `generate` y `fallback`. |
| **Aristas condicionales** | Reglas explícitas que deciden qué nodo va después según el estado. | `route_after_receive` (`retrieve` vs `invalid_question`) y `route_after_retrieve` (`generate` vs `fallback`). |
| **Checkpointing (`MemorySaver`)** | Guarda un snapshot del estado tras cada transición usando `thread_id`. | Permite inspeccionar o retomar corridas con `get_agent_checkpoints()`. |
| **Reducer (`operator.add`)** | Indica a LangGraph que **acumule** una lista en vez de sobrescribirla. | `trace: Annotated[list[TraceStep], operator.add]` va sumando un paso por cada nodo ejecutado. |

---

## 🗺️ Así fluye una pregunta en Nexova

```text
START
  │
  ▼
[ receive_question ]  ──(valida y limpia la pregunta)
  │
  ├── is_valid_question = False ──▶ [ invalid_question ] ──(0 llamadas RAG/LLM)──▶ END
  │
  └── is_valid_question = True  ──▶ [ retrieve ] ──(llama a data/pipelines/rag.py:retrieve)
                                      │
                                      ├── has_context = True  ──▶ [ generate ] ──▶ END
                                      │
                                      └── has_context = False ──▶ [ fallback ] ──▶ END
```

Fíjate en un detalle clave: **no reescribimos ni duplicamos el RAG**. Los nodos simplemente envuelven `retrieve()` y `generate_answer()` que ya existían, y añaden registro de tiempos, fuentes y ruta tomada.

---

## 📂 Qué hace cada archivo

| Archivo | Para qué sirve |
| --- | --- |
| `agents/sales_assistant/state.py` | Define `AgentState` y `TraceStep` con tipos claros. |
| `agents/sales_assistant/nodes.py` | Implementa `make_retrieve_node`, `route_after_retrieve`, `make_generate_node` y `fallback_node`. Permite inyectar stubs en tests sin tocar código. |
| `agents/sales_assistant/tracing.py` | Mide duración en milisegundos (`build_trace_step`), resume fuentes y guarda cada corrida en `data/eval/agent_traces.jsonl`. |
| `agents/sales_assistant/graph.py` | Compila el `StateGraph` (`build_sales_assistant_graph`) y expone `run_agent(question)`. |
| `services/api/routes/knowledge.py` | Conecta `POST /knowledge/query` con `run_agent()`, loguea `run_id` y `route` en servidor, y devuelve al cliente **solo** `{"answer": "..."}`. |
| `agents/_template/langgraph-rag-template.md` | Plantilla lista para copiar y aplicar este mismo patrón en cualquier otro RAG futuro. |

---

## 🔍 Cómo se ve una traza real (`agent_traces.jsonl`)

Cada vez que corre `run_agent()`, se guarda una línea JSON en `data/eval/agent_traces.jsonl`:

**1. Pregunta dentro de dominio (`route: "generate"`):**
```json
{
  "run_id": "a1b2c3d4e5f6",
  "question": "¿Cuánto cuesta un programa de formación de 8 semanas?",
  "route": "generate",
  "has_context": true,
  "chunk_count": 3,
  "sources": [{"source_document": "pricing-model", "section": "Formación corporativa", "chunk_index": 2}],
  "trace": [
    {"node": "retrieve", "duration_ms": 145.2, "summary": "Recuperados 3 chunks con min_score=0.25."},
    {"node": "generate", "duration_ms": 820.4, "summary": "Respuesta generada a partir de 3 chunks."}
  ]
}
```

**2. Pregunta fuera de dominio (`route: "fallback"`):**
```json
{
  "run_id": "f6e5d4c3b2a1",
  "question": "¿Cuál es la receta de la paella?",
  "route": "fallback",
  "has_context": false,
  "chunk_count": 0,
  "sources": [],
  "trace": [
    {"node": "retrieve", "duration_ms": 110.8, "summary": "Recuperados 0 chunks con min_score=0.25."},
    {"node": "fallback", "duration_ms": 0.1, "summary": "Sin contexto suficiente por encima del umbral; devuelta respuesta segura."}
  ]
}
```
En el caso 2 se ve al instante que el agente **ni siquiera llamó al LLM**: ahorró coste, latencia y evitó cualquier alucinación.

---

## 🧪 Cómo probamos cada pieza sin Qdrant ni LLM en vivo

En `tests/agents/test_sales_assistant_graph.py` y en `tests/pipelines/test_agent_evals.py` usamos stubs en memoria y trazas JSONL reales para comprobar:
- Cada nodo por separado (`receive_question`, `invalid_question`, `retrieve`, `generate`, `fallback`).
- Las decisiones puras `route_after_receive` y `route_after_retrieve`.
- El grafo compilado en todas sus ramas (y que en `fallback` e `invalid_question` el LLM tiene `0` llamadas).
- El historial de checkpoints con `MemorySaver` y `get_agent_checkpoints()`.
- **4 evals sobre el trace JSONL** en `tests/pipelines/test_agent_evals.py`, incluyendo anclaje real contra los documentos de `docs/company-knowledge-base/`.

Para ejecutarlas:

```powershell
uv run --project services/api python -m pytest tests/pipelines/test_agent_evals.py tests/pipelines/test_rag.py tests/agents/test_sales_assistant_graph.py -v
uv run --project services/api pytest -c services/api/pyproject.toml services/api/tests/test_knowledge.py -v
```

---

## 🚀 Cómo te prepara esto para la Parte 2

Al tener un grafo con estado tipado y nodos desacoplados, añadir nuevas capacidades en la Parte 2 (memoria conversacional, herramientas, re-ranking o validación de reglas comerciales) significa **añadir un nodo y una arista** sin romper ni reescribir el RAG base.

📍 [Grafo del agente](agents/sales_assistant/graph.py) · [Plantilla reutilizable](agents/_template/langgraph-rag-template.md) · [Tests del agente](tests/agents/test_sales_assistant_graph.py).

🏠 [Volver al índice](APRENDIENDO.md)
