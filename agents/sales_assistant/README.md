# Sales Assistant Agent (`agents/sales_assistant`)

> Versión en español disponible en [`README.es.md`](./README.es.md).

LangGraph `StateGraph` orchestration for Nexova's commercial SDR assistant. It wraps the existing RAG primitives (`retrieve` and `generate_answer` in `data/pipelines/rag.py`) without duplicating retrieval or embedding logic, adding explicit state, single-responsibility nodes, conditional routing, and per-run tracing.

## Graph Architecture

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

## Files

| File | Responsibility |
| --- | --- |
| `state.py` | `AgentState` and `TraceStep` `TypedDict` definitions (`trace` accumulated via `operator.add`). |
| `nodes.py` | Single-responsibility nodes (`receive_question_node`, `invalid_question_node`, `make_retrieve_node`, `make_generate_node`, `fallback_node`) and conditional edges (`route_after_receive`, `route_after_retrieve`). |
| `tracing.py` | Structured logger `nexova.agent.trace` and JSONL persistence (`data/eval/agent_traces.jsonl`). |
| `graph.py` | `build_sales_assistant_graph()` (with `MemorySaver` checkpointing), `get_agent_checkpoints()`, and `run_agent()`. |

## Run & Test

```powershell
uv run --project services/api python -m pytest tests/pipelines/test_agent_evals.py tests/agents/test_sales_assistant_graph.py -v
```
