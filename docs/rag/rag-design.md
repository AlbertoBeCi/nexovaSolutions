# Diseño Técnico RAG — Base de Conocimiento Comercial (Nexova Solutions)

## 1. Resumen y Audiencia

Este sistema RAG asiste en tiempo real a los **18 account managers y SDRs** del equipo de Marcos Ibáñez (Director de Ventas) antes o durante llamadas con prospectos. Responde en español con la voz de un **vendedor de Nexova Solutions**: seguro, orientado a cerrar y estrictamente fiel a las cifras, plazos y condiciones comerciales aprobadas.

---

## 2. Proceso RAG de Extremo a Extremo

```mermaid
flowchart LR
    KB["docs/company-knowledge-base/<br/>(4 archivos .es.md)"] -->|"chunk_documents()"| Chunks["13 chunks semánticos<br/>+ metadatos de dominio"]
    Chunks -->|"embed() [pplx-embed-v1-0.6b]"| Vectors["Vectores 1024d"]
    Vectors -->|"setup() [recreate + uuid5]"| Qdrant[("Qdrant<br/>nexova_knowledge")]

    User["SDR / Account Manager<br/>(uis/backoffice /asistente)"] -->|"POST /knowledge/query"| API["FastAPI<br/>routes/knowledge.py"]
    API -->|"query(question)"| Retrieve["retrieve(k=5, min_score=0.25)"]
    Retrieve -->|"embed(question)"| Qdrant
    Qdrant -->|"Payloads >= min_score"| Gen["generate_answer()<br/>[gpt-6-luna]"]
    Gen -->|"answer (string)"| API
```

### Separación estricta de responsabilidades
- **`data/process/rag.py` (Fase 1 — Indexación):** `chunk_documents()`, `embed()` y `setup()`.
- **`data/pipelines/rag.py` (Fase 2 — Recuperación y Generación):**
  - `retrieve(query, *, k=5, min_score=DEFAULT_MIN_SCORE) -> list[dict]`
  - `generate_answer(question, context) -> str`
  - `query(question) -> str` (compone `retrieve()` + `generate_answer()`, desacoplados para reutilización directa en futuros agentes LangGraph).
- **`services/api/routes/knowledge.py` (Fase 3 — HTTP):** `POST /knowledge/query` acepta `{"question": "..."}` y devuelve exclusivamente `{"answer": "..."}` sin exponer chunks crudos ni scores al cliente.
- **`uis/backoffice/src/app/asistente/page.tsx` (Fase 4 — UI):** interfaz en modo claro/oscuro con estados de carga, error y preguntas rápidas de llamada.

---

## 3. Estrategia de Chunking

Los 4 documentos fuente en `docs/company-knowledge-base/` solo utilizan encabezado `#` para el título principal del archivo. Un corte fijo por caracteres partiría condiciones contractuales dependientes (por ejemplo, separar la tarifa del 22% de su esquema 30/30/40 o de la garantía de reemplazo de 6 meses).

Por ello se implementó **chunking semántico por unidad lógica de negocio**, produciendo **13 chunks autocontenidos** (`>= 3` por documento):

| `source_document` | Archivo fuente | Chunks | Unidades semánticas preservadas |
| --- | --- | :---: | --- |
| `service-lines` | `nexova-service-lines.es.md` | 3 | 1 chunk por línea de servicio (Headhunting, Outsourcing, Formación) + nota de contratación independiente |
| `pricing-model` | `nexova-pricing-model.es.md` | 3 | 1 chunk por bloque tarifario completo con sus reglas de facturación, penalidad y límites de grupo |
| `hiring-process-sla` | `nexova-hiring-process-sla.es.md` | 3 | (1) Promedios por perfil + cláusula de no-garantía contractual; (2) escalamiento a las 4 semanas a Javier Almeida; (3) excepción geográfica |
| `objection-handling` | `nexova-objection-handling.es.md` | 4 | 1 chunk por par completo **Objeción del prospecto + Respuesta sugerida** |

Cada punto almacenado en Qdrant conserva los metadatos exigidos por el briefing:
`company="nexova"`, `source_document`, `section`, `language="es"`, `chunk_index` y `text`.

---

## 4. Prácticas de Embeddings, Modelos y Umbral `min_score`

- **Gateway LLM:** `https://llm.4geeks.ai/v1` (autenticado vía `OPENAI_KEY` en `.env`, sin exponer claves en código ni cliente).
- **Modelo de embeddings dedicado (`embed()`):** `madrid-spain/openrouter/perplexity/pplx-embed-v1-0.6b`
  - **Dimensión del vector:** `1024`
  - **Métrica de distancia en Qdrant:** `Cosine` (`Distance.COSINE`)
  - **Normalización previa:** colapso de saltos de línea/espacios múltiples (`re.sub(r"\s+", " ", text).strip()`) aplicado de forma idéntica en indexación (`setup()`) y consulta (`retrieve()`).
- **Modelo de generación dedicado (`generate_answer()`):** `madrid-spain/openrouter/openai/gpt-6-luna` (`temperature=0.1` para máxima fidelidad a cifras y plazos). Nunca se reutiliza el modelo de generación para embeddings.
- **Umbral mínimo de similitud (`DEFAULT_MIN_SCORE = 0.25`):** filtra candidatos irrelevantes tras `query_points(limit=k)`. Si ningún chunk supera `min_score`, `retrieve()` devuelve `[]` y `generate_answer()` responde honestamente que no existe información suficiente en la base de conocimiento sin inventar condiciones ni tarifas.
- **Idempotencia en `setup()`:** colección `nexova_knowledge` con estrategia **recreate limpio** (`delete_collection` si existe + `create_collection`) e **IDs deterministas `uuid5(NAMESPACE_URL, f"nexova:{source_document}:{chunk_index}")`**, garantizando exactamente 13 puntos sin duplicados entre ejecuciones repetidas.

---

## 5. Reglas de Negocio y Evaluación (`Recall@3`)

El prompt de sistema refuerza las tres restricciones críticas del briefing:
1. Nunca ofrecer descuentos sobre la tarifa del 22% (remitir la aprobación a **Marcos Ibáñez**).
2. Presentar los tiempos de entrega (`5`, `6`, `8` semanas) como **promedios**, nunca como garantías contractuales, salvo la garantía de reemplazo gratuito de **6 meses**.
3. Comunicar con transparencia el historial previo con empresas competidoras (sin conflicto directo simultáneo).

Las consultas de evaluación (`10` preguntas cubriendo los 4 documentos y 3 objeciones reales) viven en [`data/eval/test-queries.json`](../../data/eval/test-queries.json) y se evaluaron en vivo contra Qdrant con [`scripts/eval_rag.py`](../../scripts/eval_rag.py), obteniendo **Recall@3 = 10/10 (100.0%)** (superando ampliamente el umbral mínimo del 80%).
