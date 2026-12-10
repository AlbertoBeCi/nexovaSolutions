---
trigger: always_on
description: "Exige commits atomicos, cohesivos, verificables y con staging explicito."
---

# Commits atómicos

**Alcance:** siempre activa — aplica a todo cambio y commit en el repositorio.

Deriva de [`AGENTS.md`](../../AGENTS.md) (secciones 4 y 5).

## Reglas

1. **Un commit = una responsabilidad cohesiva y verificable.** Cada commit debe representar un cambio lógico completo (por ejemplo: una dependencia, un módulo/feature, su integración en la API, sus pruebas, o documentación), de modo que pueda revisarse y revertirse de forma independiente sin romper el repositorio.
2. **No mezclar cambios no relacionados.** Separa en commits distintos:
   - Cambios de dependencias (`pyproject.toml`, `uv.lock`, `package.json`).
   - Implementación funcional nueva (`feat:`).
   - Integraciones o cableado entre capas cuando tengan entidad propia.
   - Pruebas unitarias o de integración (`test:`) si se añaden en su propio bloque verificable.
   - Documentación, reglas o guías (`docs:`).
   - Refactorizaciones previas o posteriores (`refactor:`).
3. **Staging explícito obligatorio.** Usa siempre `git add <rutas>` indicando los archivos concretos del hito. Nunca uses `git add .` ni `git add -A` a ciegas.
4. **Verifica antes de commitear.** Antes de cada commit que toque código, ejecuta las comprobaciones del área afectada (tests, linter o import/typecheck) y confirma con `git diff --staged` que solo van los archivos de ese cambio.
5. **Convención de mensajes.** Sigue el formato de `AGENTS.md`:
   - `<tipo>: <descripcion breve en minuscula>` (español, presente/imperativo, **sin tildes**).
   - Sin firmas de IA (`Co-Authored-By`, `Generated with…`).

## Antes de commit

- `git diff --staged --stat` contiene únicamente los archivos de esa única responsabilidad.
- El mensaje describe esa responsabilidad concreta en imperativo y sin tildes.
- Ningún secreto, archivo `.env*` ni archivo temporal local está en el staging.
