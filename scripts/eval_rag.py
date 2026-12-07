"""Evaluacion en vivo del RAG contra Qdrant local: setup(), Recall@3 y consultas de muestra."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from data.pipelines.rag import DEFAULT_MIN_SCORE, query, retrieve  # noqa: E402
from data.process.rag import setup  # noqa: E402


def main() -> int:
    setup_summary = setup()
    print("=== SETUP SUMMARY ===")
    print(json.dumps(setup_summary, indent=2, ensure_ascii=False))

    queries_path = REPO_ROOT / "data" / "eval" / "test-queries.json"
    items = json.loads(queries_path.read_text(encoding="utf-8"))

    hits = 0
    print("\n=== RECALL@3 EVALUATION ===")
    for item in items:
        results = retrieve(item["question"], k=3, min_score=DEFAULT_MIN_SCORE)
        matched = any(
            r.get("source_document") == item["expected_source_document"]
            and any(
                kw.lower() in (r.get("section", "") + " " + r.get("text", "")).lower()
                for kw in item["expected_section_keywords"]
            )
            for r in results
        )
        if matched:
            hits += 1
        print(
            f"[{'HIT' if matched else 'MISS'}] {item['id']} -> "
            f"{[r.get('source_document') for r in results]}"
        )

    recall_at_3 = hits / len(items)
    print(f"\nRecall@3: {hits}/{len(items)} ({recall_at_3 * 100:.1f}%)")

    print("\n=== SAMPLE GENERATED ANSWERS ===")
    for sample_q in (
        "¿Cuánto cuesta un programa de formación de 8 semanas?",
        "El prospecto dice que el 22% le parece caro y pide bajarlo al 15%. ¿Qué le digo?",
        "¿Qué pasa si la terna no me convence?",
    ):
        print(f"\nQ: {sample_q}")
        print(f"A: {query(sample_q)}")

    return 0 if recall_at_3 >= 0.8 else 1


if __name__ == "__main__":
    raise SystemExit(main())
