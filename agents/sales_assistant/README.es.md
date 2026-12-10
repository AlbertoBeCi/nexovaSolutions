# Agente Asistente Comercial (`agents/sales_assistant`)

Orquestación con LangGraph (`StateGraph`) para el asistente comercial de SDRs de Nexova. Envuelve las funciones existentes del RAG (`retrieve` y `generate_answer` en `data/pipelines/rag.py`) sin reescribir ni duplicar su lógica, haciendo explícitos el estado, los nodos, las transiciones condicionales y la trazabilidad de cada ejecución.

## Arquitectura del grafo

```mermaid
flowchart LR
    START([START]) --> retrieve[retrieve]
    retrieve -->|has_context = true| generate[generate]
    retrieve -->|has_context = false| fallback[fallback]
    generate --> END([END])
    fallback --> END
```

## Estado (`AgentState`)

- `run_id`: identificador único de la corrida.
- `question`: pregunta original del SDR / prospecto.
- `retrieved_chunks`: payloads devueltos por `retrieve()` por encima de `min_score`.
- `has_context`: booleano que gobierna la arista condicional.
- `route`: rama ejecutada (`"generate"` o `"fallback"`).
- `answer`: respuesta final generada o mensaje seguro de contexto insuficiente.
- `trace`: lista acumulativa (`Annotated[list[TraceStep], operator.add]`) con duración y resumen de cada nodo.

## Nodos y transiciones

- **`retrieve`**: invoca `retrieve()` sobre Qdrant y registra cuántos chunks superaron `min_score` y sus fuentes.
- **`route_after_retrieve`**: función pura que enruta a `"generate"` si hay contexto y a `"fallback"` si no.
- **`generate`**: invoca `generate_answer()` con el prompt comercial de Nexova.
- **`fallback`**: devuelve `INSUFFICIENT_CONTEXT_ANSWER` de forma determinista sin llamar al LLM.

## Trazabilidad

Cada ejecución con `run_agent(..., persist=True)`:
1. Emite un log estructurado en `nexova.agent.trace`.
2. Añade una línea JSON en `data/eval/agent_traces.jsonl` (configurable mediante `AGENT_TRACE_PATH`).

## Ejecución y pruebas

```powershell
uv run --project services/api python -m pytest tests/agents/test_sales_assistant_graph.py -v
```
