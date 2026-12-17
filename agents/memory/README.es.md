# Memoria del Agente (`agents/memory`)

Módulo de memoria persistente acotada y auditable en SQLite (`memories`, `pending_proposals`, `decision_audit`), separada por línea de negocio (`support`, `headhunting`, `training`), con guardrails contra PII/salarios, clasificación explícita de confirmación y consolidación sin duplicados.

Consulta [`docs/memory/memory-design.md`](../../docs/memory/memory-design.md) para el diseño completo.
