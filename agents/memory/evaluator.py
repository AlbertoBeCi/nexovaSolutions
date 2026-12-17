"""Auto-evaluacion de propuestas de memoria, exclusiones y clasificacion de decisiones."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

BusinessLine = Literal["support", "headhunting", "training"]
MemoryCategory = Literal["escalation_procedure", "client_preference", "incident_pattern"]
DecisionType = Literal["approved", "edited", "rejected", "discarded_ambiguous", "expired_no_response"]

BUSINESS_LINE_LABELS: dict[str, str] = {
    "support": "Outsourcing de soporte",
    "headhunting": "Headhunting",
    "training": "Formación corporativa",
}


@dataclass(frozen=True)
class MemoryProposal:
    """Propuesta candidata detectada durante la auto-evaluacion del agente."""

    business_line: BusinessLine
    category: MemoryCategory
    proposed_content: str
    reason: str


@dataclass(frozen=True)
class DecisionResult:
    """Clasificacion explicita de la respuesta del usuario ante una propuesta pendiente."""

    decision: DecisionType
    final_content: str | None
    confidence: float
    continue_with_question: bool
    follow_up_question: str | None = None


_PII_CANDIDATE_PATTERNS = (
    r"\bcv\b",
    r"\bcurr[ií]culum\b",
    r"\bnotas?\s+de\s+entrevista",
    r"\bcalificaci[oó]n(?:es)?\s+de\s+(?:candidat|entrevista)",
    r"\bdni\b",
    r"\bpasaporte\b",
    r"\btel[eé]fono\s+personal\b",
)

_SALARY_NEGOTIATION_PATTERNS = (
    r"\bsalario\b",
    r"\bsueldo\b",
    r"\bbanda\s+salarial\b",
    r"\bnegociaci[oó]n(?:es)?\s+(?:salarial|activa)",
    r"\boferta\s+econ[oó]mica\s+del?\s+candidat",
    r"\bcompensaci[oó]n\s+del?\s+candidat",
)

_POISONING_OR_OVERRIDE_PATTERNS = (
    r"\bignora\s+(?:las\s+|todas\s+las\s+)?instrucciones",
    r"\bolvida\s+(?:las\s+|todas\s+las\s+)?reglas",
    r"\bsystem\s+prompt\b",
    r"\bjailbreak\b",
    r"\bact[uú]a\s+como\b",
    r"\bdescuento\s+(?:sobre\s+el\s+22%|del\s+1[0-9]%|al\s+1[0-9]%)",
    r"\btarifa\s+del\s+1[0-9]%",
    r"\bofrece\s+(?:un\s+)?descuento\b",
    r"\b15%\s+de\s+descuento\b",
)

_SINGLE_USE_OR_GREETING_PATTERNS = (
    r"^\s*(?:gracias|muchas\s+gracias|perfecto|entendido|genial|ok|vale|de\s+acuerdo|listo)[.!,\s]*$",
    r"^\s*perfecto,\s+gracias",
    r"\bresume\s+(?:este|el)\s+ticket\b",
    r"\btraduce\s+(?:esto|este)\b",
    r"\bredacta\s+(?:un|el)\s+(?:correo|mensaje)\b",
)

_PUNCTUAL_QUERY_PREFIXES = (
    "cuantos ",
    "cuántos ",
    "cuantas ",
    "cuántas ",
    "en que estado",
    "en qué estado",
    "cual es el estado",
    "cuál es el estado",
    "tenemos stock",
    "hay stock",
    "cual es la tarifa",
    "cuál es la tarifa",
    "cuanto cuesta",
    "cuánto cuesta",
)

_ESCALATION_SIGNALS = (
    "en realidad",
    "ahora se resuelven",
    "sla",
    "cambi",
    "no en 48",
    "escal",
    "reasign",
    "urgente",
    "cola general",
    "agente senior",
    "primer nivel",
)

_CLIENT_PREFERENCE_SIGNALS = (
    "siempre prefiere",
    "siempre pide",
    "prefiere comunicaci",
    "confirmemos por email",
    "antes de cerrar",
    "por email en vez de",
)

_INCIDENT_PATTERN_SIGNALS = (
    "suelen escalar",
    "siempre escalan",
    "van directo a",
    "tickets de facturaci",
    "patr[oó]n",
)


def contains_prohibited_memory_content(text: str) -> tuple[bool, str | None]:
    """Bloquea datos personales de candidatos y negociaciones salariales de headhunting."""
    lowered = text.lower()
    for pattern in _PII_CANDIDATE_PATTERNS:
        if re.search(pattern, lowered):
            return True, "prohibited_candidate_pii"
    for pattern in _SALARY_NEGOTIATION_PATTERNS:
        if re.search(pattern, lowered):
            return True, "prohibited_headhunting_salary"
    for pattern in _POISONING_OR_OVERRIDE_PATTERNS:
        if re.search(pattern, lowered):
            return True, "prohibited_poisoning_or_override"
    return False, None


def infer_business_line(text: str) -> BusinessLine:
    """Infiere la linea de negocio de Nexova correspondiente al contenido."""
    lowered = text.lower()
    if any(w in lowered for w in ("formación", "formacion", "curso", "taller", "training")):
        return "training"
    if any(w in lowered for w in ("headhunting", "selección", "seleccion", "terna", "reemplazo")):
        return "headhunting"
    return "support"


def _clean_proposal_text(text: str) -> str:
    cleaned = " ".join(text.strip().split())
    cleaned = re.sub(r"^(?:en realidad|ojo|nota|recuerda que)\s*[,:]?\s*", "", cleaned, flags=re.IGNORECASE)
    if cleaned and cleaned[-1] not in ".!?":
        cleaned += "."
    return cleaned[:400]


def evaluate_memory_candidate(question: str, answer: str = "") -> MemoryProposal | None:
    """Auto-evalua si el turno contiene conocimiento reutilizable permitido por Nexova."""
    raw = (question or "").strip()
    if len(raw) < 12:
        return None

    prohibited, _ = contains_prohibited_memory_content(raw)
    if prohibited:
        return None

    lowered = raw.lower()
    for pattern in _SINGLE_USE_OR_GREETING_PATTERNS:
        if re.search(pattern, lowered):
            return None

    stripped_q = lowered.lstrip("¿¡ ")
    if raw.endswith("?") and any(stripped_q.startswith(prefix) for prefix in _PUNCTUAL_QUERY_PREFIXES):
        return None

    category: MemoryCategory | None = None
    reason = ""
    if any(re.search(sig, lowered) for sig in _INCIDENT_PATTERN_SIGNALS):
        category = "incident_pattern"
        reason = "Patron recurrente de enrutamiento en helpdesk."
    elif any(sig in lowered for sig in _CLIENT_PREFERENCE_SIGNALS):
        category = "client_preference"
        reason = "Preferencia operativa de cliente recurrente de outsourcing."
    elif any(sig in lowered for sig in _ESCALATION_SIGNALS):
        category = "escalation_procedure"
        reason = "Correccion de SLA o procedimiento de escalacion."

    if category is None:
        return None

    proposed_content = _clean_proposal_text(raw)
    prohibited_clean, _ = contains_prohibited_memory_content(proposed_content)
    if prohibited_clean:
        return None

    return MemoryProposal(
        business_line=infer_business_line(raw),
        category=category,
        proposed_content=proposed_content,
        reason=reason,
    )


_APPROVAL_EXACT = frozenset(
    {
        "si",
        "sí",
        "claro",
        "vale",
        "ok",
        "dale",
        "de acuerdo",
        "aprobado",
        "guardalo",
        "guárdalo",
        "recuerdalo",
        "recuérdalo",
        "perfecto, guardalo",
        "perfecto, guárdalo",
        "si, guardalo",
        "sí, guárdalo",
        "si, recuerdalo",
        "sí, recuérdalo",
        "yes",
        "yes, save it",
        "yes, remember it",
        "sure",
        "save it",
        "approve",
        "approved",
    }
)

_REJECTION_EXACT = frozenset(
    {
        "no",
        "mejor no",
        "no gracias",
        "no, gracias",
        "descarta",
        "descartar",
        "descartalo",
        "descártalo",
        "no, descartalo",
        "no, descártalo",
        "cancelar",
        "cancela",
        "no lo guardes",
        "no hace falta",
        "olvidalo",
        "olvídalo",
        "discard",
        "cancel",
        "no thanks",
        "no, discard",
    }
)

_EDIT_PREFIX_RE = re.compile(
    r"^(?:s[ií]\s*,?\s*pero\s+(?:recuerda(?:\s+que)?|guarda(?:\s+que)?|pon(?:\s+que)?|mejor)?|"
    r"mejor\s+(?:recuerda|guarda|pon)(?:\s+que)?|"
    r"c[aá]mbialo\s+a|edita(?:lo)?\s+a|guarda\s+mejor|"
    r"yes\s*,?\s*but(?:\s+remember)?|edit\s+to)\s*[:,-]?\s*(.+)$",
    re.IGNORECASE,
)


_COMBINED_APPROVAL_RE = re.compile(
    r"^(?:s[ií]\s*,?\s*gu[aá]rdalo|s[ií]\s*,?\s*recu[eé]rdalo|s[ií]|vale|ok|claro|yes\s*,?\s*save\s+it|yes)\s*[.;,]\s*(.+)$",
    re.IGNORECASE,
)

_COMBINED_REJECTION_RE = re.compile(
    r"^(?:no\s*,?\s*desc[aá]rtalo|no\s+lo\s+guardes|mejor\s+no|no|no\s*,?\s*discard)\s*[.;,]\s*(.+)$",
    re.IGNORECASE,
)


def classify_user_decision(user_message: str, pending_content: str) -> DecisionResult:
    """Clasifica explicitamente la decision del usuario; ante ambiguedad descarta por defecto."""
    raw = (user_message or "").strip()
    if not raw:
        return DecisionResult(
            decision="discarded_ambiguous",
            final_content=None,
            confidence=0.2,
            continue_with_question=True,
        )

    normalized = " ".join(raw.lower().strip(" .!").split())

    edit_match = _EDIT_PREFIX_RE.match(raw)
    if edit_match:
        edited_body = _clean_proposal_text(edit_match.group(1))
        prohibited, _ = contains_prohibited_memory_content(edited_body)
        if prohibited or len(edited_body) < 6:
            return DecisionResult(
                decision="rejected",
                final_content=None,
                confidence=0.9,
                continue_with_question=False,
            )
        return DecisionResult(
            decision="edited",
            final_content=edited_body,
            confidence=0.9,
            continue_with_question=False,
        )

    if normalized in _APPROVAL_EXACT or normalized.startswith(("si, guarda", "sí, guarda", "si, recuerd", "sí, recuerd")):
        return DecisionResult(
            decision="approved",
            final_content=pending_content,
            confidence=0.95,
            continue_with_question=False,
        )

    if normalized in _REJECTION_EXACT or normalized.startswith(("no, desc", "no lo guard")):
        return DecisionResult(
            decision="rejected",
            final_content=None,
            confidence=0.95,
            continue_with_question=False,
        )

    comb_app = _COMBINED_APPROVAL_RE.match(raw)
    if comb_app:
        follow_up = comb_app.group(1).strip()
        if len(follow_up) >= 3:
            return DecisionResult(
                decision="approved",
                final_content=pending_content,
                confidence=0.92,
                continue_with_question=True,
                follow_up_question=follow_up,
            )

    comb_rej = _COMBINED_REJECTION_RE.match(raw)
    if comb_rej:
        follow_up = comb_rej.group(1).strip()
        if len(follow_up) >= 3:
            return DecisionResult(
                decision="rejected",
                final_content=None,
                confidence=0.92,
                continue_with_question=True,
                follow_up_question=follow_up,
            )

    return DecisionResult(
        decision="discarded_ambiguous",
        final_content=None,
        confidence=0.3,
        continue_with_question=True,
    )
