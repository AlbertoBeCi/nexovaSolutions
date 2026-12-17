"""Almacen persistente SQLite para memoria acotada, propuestas pendientes y auditoria."""
from __future__ import annotations

import os
import re
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from agents.memory.evaluator import (
    DecisionType,
    MemoryProposal,
    contains_prohibited_memory_content,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MEMORY_DB_PATH = REPO_ROOT / "data" / "process" / "agent_memory.db"
MAX_MEMORIES_PER_LINE = 50
DEFAULT_PROPOSAL_TTL_MINUTES = 30

_STOPWORDS = frozenset(
    {
        "a",
        "al",
        "ante",
        "con",
        "de",
        "del",
        "el",
        "en",
        "es",
        "la",
        "las",
        "los",
        "no",
        "para",
        "por",
        "que",
        "se",
        "si",
        "su",
        "un",
        "una",
        "y",
        "ahora",
        "antes",
        "este",
        "esta",
        "pero",
        "como",
    }
)


def resolve_memory_db_path(db_path: Path | str | None = None) -> Path:
    if db_path is not None:
        return Path(db_path)
    env_path = os.getenv("AGENT_MEMORY_DB_PATH", "").strip()
    if env_path:
        return Path(env_path)
    return DEFAULT_MEMORY_DB_PATH


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _tokenize(text: str) -> set[str]:
    words = re.findall(r"[a-zA-ZáéíóúñÁÉÍÓÚÑ0-9]{3,}", text.lower())
    return {w for w in words if w not in _STOPWORDS}


def _normalized_key(text: str) -> str:
    tokens = sorted(_tokenize(text))
    return "-".join(tokens[:6]) or "general"


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


class MemoryStore:
    """Gestiona propuestas pendientes, auditoria de decisiones y memoria consolidada."""

    def __init__(
        self,
        db_path: Path | str | None = None,
        *,
        max_per_line: int = MAX_MEMORIES_PER_LINE,
        proposal_ttl_minutes: int = DEFAULT_PROPOSAL_TTL_MINUTES,
    ) -> None:
        self.db_path = resolve_memory_db_path(db_path)
        self.max_per_line = max_per_line
        self.proposal_ttl_minutes = proposal_ttl_minutes
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS memories (
                    id TEXT PRIMARY KEY,
                    business_line TEXT NOT NULL,
                    category TEXT NOT NULL,
                    content TEXT NOT NULL,
                    normalized_key TEXT NOT NULL,
                    approved_by TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    last_accessed_at TEXT NOT NULL,
                    usage_count INTEGER NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS pending_proposals (
                    id TEXT PRIMARY KEY,
                    thread_id TEXT NOT NULL,
                    business_line TEXT NOT NULL,
                    category TEXT NOT NULL,
                    proposed_content TEXT NOT NULL,
                    source_question TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    status TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS decision_audit (
                    id TEXT PRIMARY KEY,
                    proposal_id TEXT NOT NULL,
                    thread_id TEXT NOT NULL,
                    proposed_content TEXT NOT NULL,
                    business_line TEXT NOT NULL,
                    category TEXT NOT NULL,
                    decision TEXT NOT NULL,
                    final_content TEXT,
                    decided_by TEXT NOT NULL,
                    confidence REAL NOT NULL,
                    proposed_at TEXT NOT NULL,
                    decided_at TEXT NOT NULL
                );
                """
            )

    def save_pending_proposal(
        self,
        *,
        thread_id: str,
        proposal: MemoryProposal,
        source_question: str,
    ) -> dict[str, Any]:
        """Guarda una propuesta pendiente sin escribir todavia en `memories`."""
        now = _utc_now()
        proposal_id = uuid4().hex[:12]
        with self._connect() as conn:
            conn.execute(
                "UPDATE pending_proposals SET status = 'superseded' WHERE thread_id = ? AND status = 'pending'",
                (thread_id,),
            )
            conn.execute(
                """
                INSERT INTO pending_proposals
                    (id, thread_id, business_line, category, proposed_content, source_question, created_at, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
                """,
                (
                    proposal_id,
                    thread_id,
                    proposal.business_line,
                    proposal.category,
                    proposal.proposed_content,
                    source_question,
                    now,
                ),
            )
        return {
            "id": proposal_id,
            "thread_id": thread_id,
            "business_line": proposal.business_line,
            "category": proposal.category,
            "proposed_content": proposal.proposed_content,
            "created_at": now,
            "status": "pending",
        }

    def get_pending_proposal(self, thread_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM pending_proposals
                WHERE thread_id = ? AND status = 'pending'
                ORDER BY created_at DESC LIMIT 1
                """,
                (thread_id,),
            ).fetchone()
            if row is None:
                return None

            created_at = datetime.fromisoformat(row["created_at"])
            now_dt = datetime.now(timezone.utc)
            if now_dt - created_at > timedelta(minutes=self.proposal_ttl_minutes):
                conn.execute(
                    "UPDATE pending_proposals SET status = 'expired' WHERE id = ?",
                    (row["id"],),
                )
                conn.execute(
                    """
                    INSERT INTO decision_audit
                        (id, proposal_id, thread_id, proposed_content, business_line, category,
                         decision, final_content, decided_by, confidence, proposed_at, decided_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'expired_no_response', NULL, 'system:ttl_expiration', 1.0, ?, ?)
                    """,
                    (
                        uuid4().hex[:12],
                        row["id"],
                        row["thread_id"],
                        row["proposed_content"],
                        row["business_line"],
                        row["category"],
                        row["created_at"],
                        now_dt.isoformat(),
                    ),
                )
                return None
        return dict(row)

    def record_decision_and_consolidate(
        self,
        proposal_id: str,
        *,
        decision: DecisionType,
        final_content: str | None,
        decided_by: str,
        confidence: float,
    ) -> dict[str, Any]:
        """Registra toda decision en auditoria y consolida en `memories` solo si fue aprobada/editada."""
        now = _utc_now()
        audit_id = uuid4().hex[:12]

        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM pending_proposals WHERE id = ?",
                (proposal_id,),
            ).fetchone()
            if row is None:
                raise ValueError(f"Propuesta de memoria '{proposal_id}' no encontrada.")

            effective_decision = decision
            effective_content = final_content
            if effective_decision in ("approved", "edited") and effective_content:
                prohibited, _ = contains_prohibited_memory_content(effective_content)
                if prohibited:
                    effective_decision = "rejected"
                    effective_content = None

            conn.execute(
                "UPDATE pending_proposals SET status = 'resolved' WHERE id = ?",
                (proposal_id,),
            )
            conn.execute(
                """
                INSERT INTO decision_audit
                    (id, proposal_id, thread_id, proposed_content, business_line, category,
                     decision, final_content, decided_by, confidence, proposed_at, decided_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    audit_id,
                    proposal_id,
                    row["thread_id"],
                    row["proposed_content"],
                    row["business_line"],
                    row["category"],
                    effective_decision,
                    effective_content,
                    decided_by,
                    confidence,
                    row["created_at"],
                    now,
                ),
            )

            memory_id: str | None = None
            consolidated_action = "none"
            if effective_decision in ("approved", "edited") and effective_content:
                memory_id, consolidated_action = self._consolidate_memory(
                    conn,
                    business_line=row["business_line"],
                    category=row["category"],
                    content=effective_content,
                    approved_by=decided_by,
                    now=now,
                )

        return {
            "audit_id": audit_id,
            "proposal_id": proposal_id,
            "decision": effective_decision,
            "final_content": effective_content,
            "memory_id": memory_id,
            "consolidated_action": consolidated_action,
            "decided_by": decided_by,
            "decided_at": now,
        }

    def _consolidate_memory(
        self,
        conn: sqlite3.Connection,
        *,
        business_line: str,
        category: str,
        content: str,
        approved_by: str,
        now: str,
    ) -> tuple[str, str]:
        """Deduplica/reemplaza memorias equivalentes y aplica tope maximo por linea."""
        new_tokens = _tokenize(content)
        new_key = _normalized_key(content)

        existing_rows = conn.execute(
            "SELECT * FROM memories WHERE business_line = ? AND category = ?",
            (business_line, category),
        ).fetchall()

        best_match: sqlite3.Row | None = None
        best_score = 0.0
        for item in existing_rows:
            if item["normalized_key"] == new_key:
                best_match = item
                best_score = 1.0
                break
            sim = _jaccard(new_tokens, _tokenize(item["content"]))
            if sim >= 0.45 and sim > best_score:
                best_match = item
                best_score = sim

        if best_match is not None:
            conn.execute(
                """
                UPDATE memories
                SET content = ?, normalized_key = ?, approved_by = ?, updated_at = ?, last_accessed_at = ?
                WHERE id = ?
                """,
                (content, new_key, approved_by, now, now, best_match["id"]),
            )
            return str(best_match["id"]), "updated"

        memory_id = uuid4().hex[:12]
        conn.execute(
            """
            INSERT INTO memories
                (id, business_line, category, content, normalized_key, approved_by,
                 created_at, updated_at, last_accessed_at, usage_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
            """,
            (memory_id, business_line, category, content, new_key, approved_by, now, now, now),
        )
        self._enforce_limit(conn, business_line)
        return memory_id, "inserted"

    def _enforce_limit(self, conn: sqlite3.Connection, business_line: str) -> None:
        count_row = conn.execute(
            "SELECT COUNT(*) AS cnt FROM memories WHERE business_line = ?",
            (business_line,),
        ).fetchone()
        total = int(count_row["cnt"]) if count_row else 0
        excess = total - self.max_per_line
        if excess > 0:
            conn.execute(
                """
                DELETE FROM memories WHERE id IN (
                    SELECT id FROM memories
                    WHERE business_line = ?
                    ORDER BY usage_count ASC, last_accessed_at ASC, created_at ASC
                    LIMIT ?
                )
                """,
                (business_line, excess),
            )

    def retrieve_memories(
        self,
        query: str,
        *,
        business_line: str | None = None,
        limit: int = 3,
    ) -> list[dict[str, Any]]:
        """Recupera memorias aprobadas relevantes y actualiza sus estadisticas de uso."""
        q_tokens = _tokenize(query)
        with self._connect() as conn:
            if business_line:
                rows = conn.execute(
                    "SELECT * FROM memories WHERE business_line = ? ORDER BY updated_at DESC",
                    (business_line,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM memories ORDER BY updated_at DESC",
                ).fetchall()

            scored: list[tuple[float, dict[str, Any]]] = []
            for row in rows:
                d = dict(row)
                m_tokens = _tokenize(d["content"])
                overlap = len(q_tokens & m_tokens)
                score = overlap / max(len(q_tokens), 1) if overlap > 0 else 0.0
                if score > 0:
                    scored.append((score, d))

            scored.sort(key=lambda pair: pair[0], reverse=True)
            selected = [item for _, item in scored[:limit]]

            if selected:
                now = _utc_now()
                for item in selected:
                    conn.execute(
                        "UPDATE memories SET usage_count = usage_count + 1, last_accessed_at = ? WHERE id = ?",
                        (now, item["id"]),
                    )
        return selected

    def list_memories(self, business_line: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if business_line:
                rows = conn.execute(
                    "SELECT * FROM memories WHERE business_line = ? ORDER BY updated_at DESC",
                    (business_line,),
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM memories ORDER BY updated_at DESC").fetchall()
        return [dict(r) for r in rows]

    def list_audit_log(self, thread_id: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if thread_id:
                rows = conn.execute(
                    "SELECT * FROM decision_audit WHERE thread_id = ? ORDER BY decided_at DESC",
                    (thread_id,),
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM decision_audit ORDER BY decided_at DESC").fetchall()
        return [dict(r) for r in rows]
