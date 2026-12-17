# Diseño de Memoria y Auto-mejora del Agente (`docs/disenoMemoryAgent.md`)

**Ticket:** `#MEM-092` · **Rama:** `feature/agent-memory` · **Empresa:** Nexova Solutions (España y Miami).

---

## 1. Selección de Arquitectura de Memoria

- **Backend persistente elegido:** almacén relacional acotado en **SQLite** (`data/process/agent_memory.db`, configurable con `AGENT_MEMORY_DB_PATH`) mediante una interfaz explícita de lectura/escritura (`agents/memory/store.py:MemoryStore`).
- **Separación estricta del RAG (`nexova_knowledge`):**
  - El almacén Qdrant `nexova_knowledge` sigue siendo **estrictamente de solo lectura** para la documentación curada de Nexova (`docs/company-knowledge-base/`).
  - La memoria episódica/operativa aprobada vive en su propio store (`MemoryStore`), evitando contaminar los *evals* de retrieval o introducir *prompt/rag poisoning* en los documentos oficiales.
- **Separación por línea de negocio (`business_line`):**
  - Las memorias se particionan en `support` (outsourcing de soporte / helpdesk de Roberto Díaz), `headhunting` y `training` (formación corporativa).
  - Así se evita mezclar reglas de escalación de tickets con políticas comerciales o de formación, se aplican cuotas independientes y se facilita bloquear información prohibida de headhunting.

---

## 2. Respuestas a las Decisiones de Diseño

### 2.1 ¿Qué tipo(s) de memoria necesita realmente Nexova y por qué se descartaron las otras opciones?
Nexova necesita **memoria episódica/operativa estructurada y curada** (hechos cortos aprobados por humanos: cambios de SLA, preferencias de clientes empresa de outsourcing y patrones de enrutamiento del helpdesk).
- **Por qué se descartó otra VectorDB para memoria:** con decenas de reglas por línea de negocio, la similitud vectorial aproximada no aporta ventaja frente a consultas deterministas + solapamiento léxico, y complica la actualización *in-place* y la auditoría por `id`.
- **Por qué se descartó un Knowledge Graph:** las reglas operativas de soporte son hechos autocontenidos, no jerarquías profundas multi-salto.
- **Por qué se descartó Fine-tuning (memoria paramétrica):** es costoso, lento de actualizar cuando cambia un SLA semanal y no permite "olvidar" selectivamente una regla rechazada o reemplazada.

### 2.2 ¿Qué información nunca debería entrar en la memoria del agente?
De acuerdo con `CONTEXT.md` y el BRIEFING de Nexova, `contains_prohibited_memory_content()` bloquea (tanto en la auto-evaluación como antes de consolidar):
- **Datos personales de candidatos** de procesos de selección (CVs, currículums, calificaciones, notas de entrevista, DNI/pasaporte/teléfono personal) — viven en el ATS, nunca en la memoria conversacional.
- **Salarios y negociaciones económicas activas** de headhunting.
- **Consultas puntuales, cierres de cortesía y tareas de un solo uso.**

### 2.3 ¿Cómo decide el agente qué olvidar y qué pasa si el usuario nunca responde?
- **Qué olvidar (curación y consolidación):**
  1. **Deduplicación / reemplazo in-place:** al aprobar o editar una regla equivalente en la misma `business_line` y `category` (`normalized_key` idéntica o similitud Jaccard `>= 0.45`), se actualiza la entrada existente (ej. SLA de 48h → 24h) sin duplicar entradas.
  2. **Límite estricto por línea (`MAX_MEMORIES_PER_LINE = 50`):** si se supera el tope, se purgan automáticamente las entradas con menor `usage_count`, `last_accessed_at` más antiguo y `created_at` más antiguo (política LFU/LRU).
- **Si el usuario nunca responde (expiración TTL) o cambia de tema:**
  - Cada propuesta pendiente tiene un **TTL de 30 minutos** (`DEFAULT_PROPOSAL_TTL_MINUTES = 30`). Si caduca sin respuesta, `get_pending_proposal()` la marca como `expired`, registra `expired_no_response` en `decision_audit` y **nunca** la guarda en `memories`.
  - Si el usuario cambia de tema o responde de forma ambigua, `classify_user_decision()` la clasifica como `discarded_ambiguous` (descarte por defecto, registrado en `decision_audit`) y continúa respondiendo a la nueva consulta.

### 2.4 ¿Cómo evitamos que un usuario malicioso "envenene" la memoria?
1. **RAG intacto (solo lectura):** ninguna interacción escribe en Qdrant `nexova_knowledge`.
2. **Confirmación humana explícita + trazabilidad:** nada entra en `memories` sin aprobación (`approved`/`edited`) clasificada explícitamente y registrada en `decision_audit` con `decided_by`.
3. **Filtro anti-envenenamiento (`prohibited_poisoning_or_override`):** rechaza intentos de *prompt injection* (`ignora las instrucciones`, `system prompt`, `jailbreak`) y sobrescritura de reglas comerciales no negociables del BRIEFING (ej. ofrecer descuentos sobre la tarifa del 22%).
4. **Propuesta única por hilo:** mientras haya una propuesta pendiente sin resolver, el agente no lanza una segunda.

### 2.5 ¿Por qué no hace falta una arquitectura multi-agente?
El flujo vive dentro del **mismo grafo LangGraph** (`agents/sales_assistant/graph.py`):
- `handle_memory_decision` al inicio del turno clasifica la decisión contra `pending_proposals` (y soporta respuestas combinadas como *"Sí, guárdalo. ¿Cuál es la tarifa?"*).
- `self_evaluate_memory` al final del turno evalúa si hubo conocimiento reutilizable y propone guardarlo en la misma respuesta conversacional sin duplicar agentes ni llamadas innecesarias.

```mermaid
flowchart LR
    START([Turno]) --> receive[receive_question]
    receive --> decision[handle_memory_decision]
    decision -->|approved / edited / rejected| audit[(decision_audit)]
    audit -->|approved / edited| consolidate[(memories)]
    decision -->|sin propuesta / ambigua / combinada| classify[classify_intent]
    classify --> answer[RAG / MCP Tool]
    answer --> eval[self_evaluate_memory]
    eval -->|propuesta unica| pending[(pending_proposals)]
    pending --> ask[Pregunta al usuario en la misma respuesta]
```

---

## 3. Ejemplos de Auto-evaluación (BRIEFING)

**Generan propuesta pendiente (nunca escriben directo):**
1. *"En realidad los tickets de nómina para clientes de retail ahora se resuelven en 24 horas, no en 48 como decía el SLA anterior."* → `support / escalation_procedure`.
2. *"Ese cliente de finanzas siempre pide que le confirmemos por email antes de cerrar un ticket, aunque el sistema permita cerrarlo directo."* → `support / client_preference`.
3. *"Los tickets marcados como 'urgente' de clientes con contrato premium deben ir directo a un agente senior, no a la cola general — eso cambió este mes."* → `support / escalation_procedure`.

**Descartados ("nada que recordar"):**
1. *"¿Cuántos tickets abiertos hay ahora mismo?"* (consulta puntual en vivo).
2. *"Perfecto, gracias por la explicación."* (cierre de cortesía).
3. *"Resume este ticket en dos líneas para el reporte de Laura."* (tarea de un solo uso).

---

## 4. Evidencia de Dos Ciclos Completos (`tests/agents/test_agent_memory.py`)

### Ciclo 1 — Propuesta aprobada y reflejada en una sesión futura
1. **Turno 1 (`thread_id="session-1"`, `user_id="roberto"`):**
   - Entrada: *"Los tickets de facturación suelen escalar directo a Tom Callahan."*
   - Resultado: `self_evaluate_memory` crea propuesta pendiente en `pending_proposals` (`support / incident_pattern`) y pregunta *"¿Quieres que recuerde esto para la próxima vez?"*. `memories` sigue vacío (`0` filas).
2. **Turno 2 (`thread_id="session-1"`, `user_id="roberto"`):**
   - Entrada: *"Sí"*
   - Resultado: `handle_memory_decision` clasifica `approved`, registra en `decision_audit` (`decided_by="roberto"`) y consolida en `memories`.
3. **Turno 3 (`thread_id="session-2"`, `user_id="agente.nuevo"`, nueva sesión):**
   - Entrada: *"¿A quién escalan los tickets de facturación?"*
   - Resultado: `memory_context` recupera la memoria aprobada (`"Tom Callahan"`) y la inyecta en el contexto de generación.

### Ciclo 2 — Propuesta rechazada (auditoría registrada, memoria intacta)
1. **Turno 1 (`thread_id="thread-reject"`, `user_id="soporte.1"`):**
   - Entrada: *"Los tickets urgentes de clientes premium siempre van a senior."* → propuesta pendiente creada.
2. **Turno 2 (`thread_id="thread-reject"`, `user_id="soporte.1"`):**
   - Entrada: *"No, descártalo"*
   - Resultado: `memory_decision == "rejected"`, **no** se inserta nada en `memories`, y `decision_audit` conserva el registro completo (`decision="rejected"`, `decided_by="soporte.1"`).
