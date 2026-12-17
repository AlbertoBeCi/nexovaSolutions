# Diseño de Memoria y Auto-mejora — Nexova (`#MEM-092`)

## 1. Problema de negocio

El asistente interno de Nexova ya consulta la base de conocimiento RAG y las tools MCP (Incidents Manager e Inventario), pero cada conversación empezaba de cero. Los 30 agentes de soporte liderados por Roberto Díaz tenían que repetir correcciones de escalación, preferencias de clientes recurrentes de outsourcing y patrones del helpdesk en cada sesión.

---

## 2. Decisión de arquitectura: memoria separada por línea de negocio

Nexova opera tres líneas distintas: **`support`** (outsourcing de soporte), **`headhunting`** y **`training`** (formación corporativa).

Se eligió **separar la memoria por `business_line`** dentro de un almacén relacional acotado (`SQLite`, `data/process/agent_memory.db`) en lugar de una memoria única mezclada:
- **Aislamiento de dominio:** evita que reglas de escalación de tickets de soporte contaminen consultas de formación o headhunting.
- **Cumplimiento y seguridad:** facilita bloquear estrictamente PII de candidatos (CVs, calificaciones, notas de entrevista) y negociaciones salariales de headhunting antes de proponer y antes de consolidar.
- **Cuotas y curación independientes:** cada línea tiene su propio límite `MAX_MEMORIES_PER_LINE = 50`.

### Comparativa frente a otras arquitecturas
- **Ventana de contexto:** insuficiente entre sesiones.
- **VectorDB (RAG):** ya se usa para documentación estable (`docs/company-knowledge-base/`), pero no sustituye una memoria operativa auditada con ciclo de aprobación explícita y reemplazo de contradicciones.
- **Knowledge Graph:** innecesario en esta fase porque las reglas operativas de soporte son hechos autocontenidos, no grafos profundos de dependencias.
- **Fine-tuning:** descartado por coste, lentitud de actualización e imposibilidad de olvidar selectivamente.

---

## 3. Ciclo completo: propuesta → confirmación explícita → auditoría → consolidación

```mermaid
flowchart LR
    START([Turno del usuario]) --> receive[receive_question]
    receive --> decision[handle_memory_decision]
    decision -->|approved / edited / rejected| audit[(decision_audit)]
    audit -->|approved / edited| consolidate[(memories: actualizar o insertar + limite)]
    decision -->|sin propuesta o discarded_ambiguous| classify[classify_intent]
    classify --> answer[RAG / MCP Tool]
    answer --> eval[self_evaluate_memory]
    eval -->|candidato valido y permitido| pending[(pending_proposals)]
    pending --> ask[Proponer al usuario: Quieres que recuerde esto?]
```

### Reglas no negociables implementadas
1. **Nunca se escribe directo en `memories`:** `self_evaluate_memory` solo crea una entrada en `pending_proposals` y pregunta al usuario.
2. **Clasificación explícita y segura (`classify_user_decision`):** clasifica respuestas en `approved`, `edited`, `rejected` o `discarded_ambiguous` (soporte bilingüe ES/EN). Ante silencio o ambigüedad, **descarta por defecto** y continúa respondiendo la nueva consulta.
3. **Auditoría completa (`decision_audit`):** toda propuesta queda registrada con `proposed_content`, `decision`, `final_content`, `decided_by`, `confidence`, `proposed_at` y `decided_at`, tanto si se aprobó como si se rechazó o descartó.
4. **Consolidación y límite (`MAX_MEMORIES_PER_LINE = 50`):** al aprobar o editar, si existe una memoria equivalente en la misma `business_line` y `category` (por `normalized_key` o similitud Jaccard `>= 0.45`), se actualiza in-place en vez de duplicarse. Si se supera el límite por línea, se purga la menos usada / más antigua.

---

## 4. Exclusiones obligatorias

- Datos personales de candidatos (CVs, notas de entrevista, calificaciones, DNI/teléfono personal).
- Salarios y negociaciones activas de headhunting.
- Consultas puntuales (`¿Cuántos tickets abiertos hay ahora mismo?`), cierres de cortesía (`Perfecto, gracias...`) y tareas de un solo uso (`Resume este ticket...`).
