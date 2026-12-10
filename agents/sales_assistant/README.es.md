# Agente Asistente Comercial y Operativo (`agents/sales_assistant`)

Orquestación con LangGraph (`StateGraph`) para el asistente de Nexova. Decide de forma autónoma si la pregunta requiere:
- **Conocimiento estable (RAG):** políticas, tarifas, SLAs y objeciones en Qdrant (`data/pipelines/rag.py`).
- **Datos operativos en vivo (Tools HTTP reales):**
  - `incidents_tool` contra `services/incident-manager-api` (`GET /api/incidents/{id}`, `/summary`, `/api/incidents`).
  - `inventory_tool` contra `services/api` (`GET /inventory/products`).
- **Recuperación explícita (`tool_error_recovery`):** si una tool falla (`404`, `401/403`, `5xx`, timeout o servicio caído), responde con un aviso claro sin romper la corrida ni inventar datos.

## Arquitectura del grafo

```mermaid
flowchart LR
    START([START]) --> receive[receive_question]
    receive -->|invalida| invalid[invalid_question]
    receive -->|valida| classify[classify_intent]
    classify -->|rag| retrieve[retrieve]
    classify -->|incidents_tool| incidents[incidents_tool]
    classify -->|inventory_tool| inventory[inventory_tool]
    retrieve -->|con contexto| generate[generate]
    retrieve -->|sin contexto| fallback[fallback]
    incidents -->|ok| gen_tool[generate_from_tool]
    incidents -->|fallo| recover[tool_error_recovery]
    inventory -->|ok| gen_tool
    inventory -->|fallo| recover
    invalid --> END([END])
    generate --> END
    fallback --> END
    gen_tool --> END
    recover --> END
```

## Seguridad y trazabilidad

- El token JWT de sesión se reenvía por `config["configurable"]["auth_token"]` a las tools y **nunca** se guarda en `AgentState` ni en `data/eval/agent_traces.jsonl`.
- Checkpointing nativo con `MemorySaver` y `get_agent_checkpoints()`.

## Ejecución y pruebas

```powershell
uv run --project services/api python -m pytest tests/pipelines/test_agent_evals.py tests/agents/test_sales_assistant_graph.py tests/agents/test_external_tools.py -v
```
