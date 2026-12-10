---
trigger: glob
globs: "agents/**, tests/agents/**, tests/pipelines/**"
description: "Reglas de seguridad, contratos HTTP, enrutamiento, checkpointing y trazabilidad para agentes LangGraph y tools externas."
---

# Agentes LangGraph y tools externas (`agents/**`)

**Alcance:** cambios en `agents/**`, `tests/agents/**` y `tests/pipelines/**`.

Recoge los aprendizajes obligatorios para evitar fugas de credenciales, desajustes de esquema o errores silenciosos en tools HTTP y trazas.

## Reglas

1. **Credenciales fuera de estado, `config` y checkpoints.**
   - Nunca pases tokens JWT ni API keys dentro de `AgentState` ni en `config["configurable"]` (LangGraph los serializaría en checkpoints).
   - Usa un `ContextVar` con `try / finally: reset(...)` alrededor de `compiled.invoke(...)`.
2. **Frontera del LLM: proyección de campos y recorte de volumen.**
   - Antes de enviar el resultado de una tool al LLM, proyecta únicamente los campos públicos permitidos (excluye texto libre sensible como `description`) y acota el número de elementos de las listas.
3. **Redacción de respuestas operativas en trazas JSONL.**
   - En `route == "tool_answer"`, `persist_trace` redacta `answer_preview` como `"[redacted_operational_output]"` para no persistir respuestas operativas ni contenido devuelto por las tools en `agent_traces.jsonl`.
   - Se conservan únicamente los metadatos de auditoría de enrutamiento (`run_id`, `timestamp`, `question`, `intent`, `tool_name`, `route`, `has_context`, `chunk_count`, `sources` y `trace` con `args`/`status_code`), sin `tool_result` ni credenciales.
4. **Reset de campos efímeros al reutilizar `thread_id`.**
   - `run_agent()` debe inicializar explícitamente `tool_name=""`, `tool_args={}`, `tool_result={}`, `tool_ok=False` y `tool_error=""` en `initial_state` para que una corrida RAG posterior no herede valores de una corrida previa de tool.
5. **Fidelidad a enums y esquemas reales del backend.**
   - Mapea filtros y etiquetas contra los códigos reales compartidos en `packages/shared/` (`BRANCHES`, `STATUSES`, `SummaryOut`), nunca contra nombres inventados.
   - Si hay filtros activos (`branch`, `status`, etc.), consulta el endpoint de listado filtrado (`/api/incidents?...`), nunca `/summary` (que ignora filtros).
   - No describas todos los registros devueltos como "activos" si incluyen otros estados.
6. **Tools HTTP de solo lectura y resilientes.**
   - Usa únicamente `GET`, con `timeout` numérico explícito (p. ej. `5.0`).
   - Envuelve `response.json()` en `try / except ValueError` devolviendo `ToolResult(ok=False, error_type="invalid_response", ...)`.
   - Rechaza payloads con forma inesperada (ej. no-lista en inventario) como `invalid_response` en vez de reportar resultados vacíos.
7. **Clasificación de intención y stopwords.**
   - Si una pregunta menciona políticas, SLAs, tarifas o contratos sin un ID explícito, enrútala a `"rag"` aunque incluya palabras como "incidencias".
   - Filtra palabras genéricas (`productos`, `inventario`, `stock`, `activos`, `equipos`, etc.) al extraer `product_query` para no devolver falsos ceros.
8. **Tests que verifican reenvío real.**
   - En tests de endpoints o grafos, nunca descartes argumentos críticos (`auth_token`) en `**kwargs`: captúralos y aserta su valor exacto.

## Antes de commit

- Verificar que `auth_token` no aparece en `agent_traces.jsonl` ni en `get_agent_checkpoints()`.
- Ejecutar `pytest` sobre `tests/agents/`, `tests/pipelines/` y los tests de rutas afectados.
