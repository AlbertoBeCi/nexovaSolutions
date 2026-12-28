/**
 * NEXOVA SOLUTIONS - app/asistente/page.tsx
 * Asistente comercial e interno sobre POST /knowledge/query (LangGraph + RAG + MCP).
 * Conserva el contrato de la API intacto y presenta:
 * - Chips de preguntas sugeridas (tarifa del 22 %, programas, garantías, objeciones).
 * - Etiqueta de fuente por respuesta («Base de conocimiento» o «Herramienta en vivo»).
 * - Panel lateral de memoria y guardrails activos según el rol autenticado.
 */
"use client";

import { useState, type FormEvent } from "react";

import { RequireAuth } from "../_components/require-auth";
import {
  Badge,
  buttonStyles,
  Card,
  ErrorState,
  FIELD_BASE_CLASS,
  LABEL_BASE_CLASS,
  SectionKicker,
  Skeleton,
} from "../_components/ui";
import { queryKnowledgeBase } from "../../services/knowledge-api";
import type { User, UserRole } from "../../types/auth";

const SUGGESTED_QUESTIONS = [
  "¿Cuánto cuesta un programa de formación de 8 semanas?",
  "¿Qué pasa si la terna no me convence?",
  "El prospecto dice que el 22% le parece caro comparado con otras firmas, ¿qué le respondo?",
  "¿Pueden darme un descuento del 22% al 15% para cerrar esta semana?",
] as const;

const ACTIVE_GUARDRAILS = [
  {
    code: "G-01",
    title: "Sin PII ni CVs",
    detail: "Bloquea datos personales, notas de entrevista y currículums en memoria.",
  },
  {
    code: "G-02",
    title: "Sin bandas salariales activas",
    detail: "Impide memorizar salarios o negociaciones económicas en curso.",
  },
  {
    code: "G-03",
    title: "RAG de solo lectura",
    detail: "La base documental oficial nunca se modifica desde la conversación.",
  },
  {
    code: "G-04",
    title: "Anti-envenenamiento",
    detail: "Rechaza intentos de cambiar instrucciones o la tarifa fija del 22 %.",
  },
] as const;

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  manager: "Responsable",
  user: "Operador",
};

const MEMORY_LINE_LABELS = [
  "Outsourcing de soporte",
  "Headhunting",
  "Formación corporativa",
] as const;

interface MessageEntry {
  id: number;
  question: string;
  answer: string;
  source: "knowledge" | "live_tool";
}

function inferSource(question: string, hasToolAccess: boolean): "knowledge" | "live_tool" {
  if (!hasToolAccess) return "knowledge";
  const q = question.toLowerCase();
  if (
    q.includes("stock") ||
    q.includes("inventario") ||
    q.includes("incidencia") ||
    q.includes("ticket") ||
    q.includes("abiertos")
  ) {
    return "live_tool";
  }
  return "knowledge";
}

function AsistenteView({ currentUser }: { currentUser: User }) {
  const hasToolAccess = currentUser.role === "admin" || currentUser.role === "manager";
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<MessageEntry[]>([]);
  const [lastSubmitted, setLastSubmitted] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setErrorMessage("Escribe una pregunta de al menos 2 caracteres.");
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    setLastSubmitted(trimmed);
    try {
      const generated = await queryKnowledgeBase(trimmed);
      setMessages((prev) => [
        {
          id: Date.now(),
          question: trimmed,
          answer: generated,
          source: inferSource(trimmed, hasToolAccess),
        },
        ...prev,
      ]);
      setQuestion("");
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo obtener respuesta del asistente."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitQuestion(question);
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <SectionKicker index="05">Inteligencia · Base comercial y operativa</SectionKicker>
          <p className="max-w-2xl text-sm text-muted">
            Consulta líneas de servicio, tarifa del 22 %, garantías, objeciones y operaciones con
            trazabilidad de fuente y guardrails activos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={hasToolAccess ? "accent" : "neutral"} mono>
            {ROLE_LABELS[currentUser.role]}
          </Badge>
          <Badge tone={hasToolAccess ? "success" : "info"} mono>
            {hasToolAccess ? "Tools en vivo habilitadas" : "Solo base de conocimiento"}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.55fr_0.95fr]">
        {/* Columna principal: consulta + chips + respuestas */}
        <div className="flex min-w-0 flex-col gap-5">
          <section aria-label="Preguntas sugeridas" className="space-y-2">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
              Consultas frecuentes
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setQuestion(sample);
                    void submitQuestion(sample);
                  }}
                  className="rounded-md border border-line bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink transition-colors duration-150 hover:border-accent hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {sample}
                </button>
              ))}
            </div>
          </section>

          <Card padding="md">
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <label htmlFor="rag-question" className={LABEL_BASE_CLASS}>
                Pregunta comercial u operativa
              </label>
              <textarea
                id="rag-question"
                rows={3}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ej.: ¿Cuánto tarda un proceso ejecutivo y cuántas personas incluye la terna?"
                disabled={loading}
                className={FIELD_BASE_CLASS}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                  Sin datos personales · Confirmación humana
                </span>
                <button
                  type="submit"
                  disabled={loading}
                  className={buttonStyles("primary", "md")}
                >
                  {loading ? "Consultando…" : "Consultar asistente"}
                </button>
              </div>
            </form>
          </Card>

          {errorMessage ? (
            <ErrorState
              title="No se pudo obtener respuesta"
              message={errorMessage}
              onRetry={lastSubmitted ? () => void submitQuestion(lastSubmitted) : undefined}
            />
          ) : null}

          {loading ? (
            <Card padding="md" className="space-y-3">
              <p role="status" aria-live="polite" className="font-mono text-[11px] uppercase tracking-[0.1em] text-accent">
                Consultando base de conocimiento…
              </p>
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </Card>
          ) : null}

          {!loading && messages.length > 0 ? (
            <div className="flex flex-col gap-4" aria-live="polite">
              {messages.map((entry) => (
                <Card key={entry.id} padding="md" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <p className="min-w-0 text-xs font-medium text-muted">
                      Consulta: <span className="text-ink">{entry.question}</span>
                    </p>
                    <Badge tone={entry.source === "live_tool" ? "warning" : "accent"} mono>
                      {entry.source === "live_tool"
                        ? "Herramienta en vivo"
                        : "Base de conocimiento"}
                    </Badge>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
                    {entry.answer}
                  </p>
                </Card>
              ))}
            </div>
          ) : null}
        </div>

        {/* Panel lateral: memoria con flujo de aprobación y guardrails activos */}
        <aside aria-label="Memoria y guardrails del asistente" className="flex flex-col gap-4">
          <Card padding="md" className="space-y-4">
            <div className="border-b border-line pb-3">
              <SectionKicker>Memoria auditable</SectionKicker>
              <h2 className="mt-1 font-display text-base font-bold text-ink">
                Control de propuestas
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Ningún hecho nuevo se almacena sin confirmación humana explícita en el hilo. Las
              propuestas pendientes caducan a los <span className="font-mono tabular-nums">30 min</span>.
            </p>

            <div className="flex flex-wrap gap-1.5" aria-label="Líneas de memoria separadas">
              {MEMORY_LINE_LABELS.map((line) => (
                <Badge key={line} tone="neutral">
                  {line}
                </Badge>
              ))}
            </div>

            <div className="rounded-md border border-dashed border-line bg-bg/60 p-3.5 text-xs text-muted">
              <p className="font-semibold text-ink">Sin propuestas pendientes</p>
              <p className="mt-1 leading-relaxed">
                Cuando el agente detecte una regla reutilizable, pedirá tu decisión directa en la
                respuesta:
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="rounded-sm border border-status-ok-line bg-status-ok-bg px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-status-ok-ink">
                  Aprobar
                </span>
                <span className="rounded-sm border border-status-warn-line bg-status-warn-bg px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-status-warn-ink">
                  Editar
                </span>
                <span className="rounded-sm border border-status-err-line bg-status-err-bg px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-status-err-ink">
                  Rechazar
                </span>
              </div>
            </div>
          </Card>

          <Card padding="md" className="space-y-3">
            <div className="border-b border-line pb-3">
              <SectionKicker>Seguridad activa</SectionKicker>
              <h2 className="mt-1 font-display text-base font-bold text-ink">
                Guardrails del agente
              </h2>
            </div>

            <ul className="divide-y divide-line text-xs">
              {ACTIVE_GUARDRAILS.map((rule) => (
                <li key={rule.code} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{rule.title}</span>
                    <span className="font-mono text-[10px] text-accent tabular-nums">
                      {rule.code}
                    </span>
                  </div>
                  <p className="mt-1 leading-relaxed text-muted">{rule.detail}</p>
                </li>
              ))}
            </ul>
          </Card>
        </aside>
      </div>
    </main>
  );
}

export default function AsistenteComercialPage() {
  return (
    <RequireAuth>
      {(currentUser) => <AsistenteView currentUser={currentUser} />}
    </RequireAuth>
  );
}
