# Sales Assistant Agent (`agents/sales_assistant`)

> Versión en español disponible en [`README.es.md`](./README.es.md).

LangGraph `StateGraph` orchestration for Nexova's commercial and operational assistant. It autonomously routes each question between:
- **RAG (`retrieve` -> `generate` / `fallback`)**: stable policies, pricing, SLAs, and objection handling (`data/pipelines/rag.py`).
- **Live Incidents Tool (`incidents_tool`)**: real-time ticket lookups via `services/incident-manager-api` (`GET /api/incidents/{id}`, `/summary`, `/api/incidents`).
- **Live Inventory Tool (`inventory_tool`)**: real-time product stock via `services/api` (`GET /inventory/products`).

## Graph Architecture

```mermaid
flowchart LR
    START([START]) --> receive[receive_question]
    receive -->|invalid| invalid[invalid_question]
    receive -->|valid| classify[classify_intent]
    classify -->|rag| retrieve[retrieve]
    classify -->|incidents_tool| incidents[incidents_tool]
    classify -->|inventory_tool| inventory[inventory_tool]
    retrieve -->|has_context| generate[generate]
    retrieve -->|no_context| fallback[fallback]
    incidents -->|ok| gen_tool[generate_from_tool]
    incidents -->|error| recover[tool_error_recovery]
    inventory -->|ok| gen_tool
    inventory -->|error| recover
    invalid --> END([END])
    generate --> END
    fallback --> END
    gen_tool --> END
    recover --> END
```

## Run & Test

```powershell
uv run --project services/api python -m pytest tests/pipelines/test_agent_evals.py tests/agents/test_sales_assistant_graph.py tests/agents/test_external_tools.py -v
```
