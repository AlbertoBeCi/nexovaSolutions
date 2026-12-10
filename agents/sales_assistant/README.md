# Sales Assistant Agent (`agents/sales_assistant`)

> Versión en español disponible en [`README.es.md`](./README.es.md).

LangGraph `StateGraph` orchestration for Nexova's commercial SDR assistant. It wraps the existing RAG primitives (`retrieve` and `generate_answer` in `data/pipelines/rag.py`) without duplicating retrieval or embedding logic, adding explicit state, single-responsibility nodes, conditional routing, and per-run tracing.

## Graph Architecture

```mermaid
flowchart LR
    START([START]) --> retrieve[retrieve]
    retrieve -->|has_context = true| generate[generate]
    retrieve -->|has_context = false| fallback[fallback]
    generate --> END([END])
    fallback --> END
```

## Files

| File | Responsibility |
| --- | --- |
| `state.py` | `AgentState` and `TraceStep` `TypedDict` definitions (`trace` accumulated via `operator.add`). |
| `nodes.py` | Single-responsibility nodes (`make_retrieve_node`, `make_generate_node`, `fallback_node`) and conditional edge (`route_after_retrieve`). |
| `tracing.py` | Structured logger `nexova.agent.trace` and JSONL persistence (`data/eval/agent_traces.jsonl`). |
| `graph.py` | `build_sales_assistant_graph()` and `run_agent()`. |

## Run & Test

```powershell
uv run --project services/api python -m pytest tests/agents/test_sales_assistant_graph.py -v
```
