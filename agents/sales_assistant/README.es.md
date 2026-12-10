# Agente Asistente Comercial (`agents/sales_assistant`)

Orquestación con LangGraph (`StateGraph`) para el asistente comercial de SDRs de Nexova. Envuelve las funciones existentes del RAG (`retrieve` y `generate_answer` en `data/pipelines/rag.py`) sin reescribir ni duplicar su lógica, haciendo explícitos el estado, los nodos, las transiciones condicionales y la trazabilidad de cada ejecución.

## Arquitectura del grafo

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

## Estado (`AgentState`)

- `run_id`: identificador único de la corrida.
- `question`: pregunta original (normalizada en `receive_question`).
- `is_valid_question`: indica si la pregunta tiene contenido válido.
- `retrieved_chunks`: payloads devueltos por `retrieve()` por encima de `min_score`.
- `has_context`: booleano que gobierna la arista condicional de generación.
- `route`: rama ejecutada (`"generate"`, `"fallback"` o `"invalid_question"`).
- `answer`: respuesta final generada o mensaje seguro.
- `trace`: lista acumulativa (`Annotated[list[TraceStep], operator.add]`) con duración y resumen de cada nodo.

## Nodos, checkpointing y transiciones

- **`receive_question`**: valida/limpia la pregunta y enruta con `route_after_receive` a `"retrieve"` o `"invalid_question"`.
- **`retrieve`**: invoca `retrieve()` sobre Qdrant y registra cuántos chunks superaron `min_score` y sus fuentes.
- **`route_after_retrieve`**: función pura que enruta a `"generate"` si hay contexto y a `"fallback"` si no.
- **`generate`**: invoca `generate_answer()` con el prompt comercial de Nexova.
- **`fallback` / `invalid_question`**: devuelven mensajes deterministas sin llamar al LLM.
- **Checkpointing**: compilado con `MemorySaver` y `thread_id` por corrida, consultable con `get_agent_checkpoints()`.

## Trazabilidad

Cada ejecución con `run_agent(..., persist=True)`:
1. Emite un log estructurado en `nexova.agent.trace`.
2. Añade una línea JSON en `data/eval/agent_traces.jsonl` (configurable mediante `AGENT_TRACE_PATH`).

## Ejecución y pruebas

```powershell
uv run --project services/api python -m pytest tests/pipelines/test_agent_evals.py tests/agents/test_sales_assistant_graph.py -v
```
