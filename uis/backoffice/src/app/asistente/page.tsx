/**
 * NEXOVA SOLUTIONS - app/asistente/page.tsx
 * Interfaz comercial para SDRs y account managers sobre POST /knowledge/query.
 */
"use client";

import { useState, type FormEvent } from "react";

import { RequireAuth } from "../_components/require-auth";
import { queryKnowledgeBase } from "../../services/knowledge-api";

const SUGGESTED_QUESTIONS = [
  "¿Cuánto cuesta un programa de formación de 8 semanas?",
  "¿Qué pasa si la terna no me convence?",
  "El prospecto dice que el 22% le parece caro comparado con otras firmas, ¿qué le respondo?",
  "¿Pueden darme un descuento del 22% al 15% para cerrar esta semana?",
] as const;

export default function AsistenteComercialPage() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [lastAsked, setLastAsked] = useState<string | null>(null);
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
    setAnswer(null);
    setLastAsked(trimmed);
    try {
      const generated = await queryKnowledgeBase(trimmed);
      setAnswer(generated);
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
    <RequireAuth>
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
            Base de conocimiento comercial
          </p>
          <h1 className="text-2xl font-semibold text-foreground">
            Asistente para SDRs y Account Managers
          </h1>
          <p className="text-sm text-foreground-muted">
            Consulta líneas de servicio, tarifas, SLAs de contratación y manejo de objeciones con
            respuestas listas para llamada.
          </p>
        </header>

        <section aria-label="Preguntas rápidas" className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((sample) => (
            <button
              key={sample}
              type="button"
              disabled={loading}
              onClick={() => {
                setQuestion(sample);
                void submitQuestion(sample);
              }}
              className="rounded-lg border border-border bg-surface px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-surface-muted disabled:opacity-60"
            >
              {sample}
            </button>
          ))}
        </section>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5">
          <label htmlFor="rag-question" className="text-sm font-medium text-foreground">
            Pregunta comercial
          </label>
          <textarea
            id="rag-question"
            rows={3}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ej.: ¿Cuánto tarda un proceso de perfil ejecutivo y cuántas personas incluye la terna?"
            disabled={loading}
            className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-foreground-muted focus:outline-2 focus:outline-offset-1 focus:outline-accent disabled:opacity-60"
          />
          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Consultando base de conocimiento…" : "Consultar asistente"}
            </button>
          </div>
        </form>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
          >
            {errorMessage}
          </div>
        )}

        {answer !== null && (
          <section
            aria-live="polite"
            className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-5"
          >
            {lastAsked && (
              <p className="text-xs font-medium text-foreground-muted">
                Consulta: <span className="text-foreground">{lastAsked}</span>
              </p>
            )}
            <h2 className="text-sm font-semibold uppercase tracking-wide text-foreground-muted">
              Respuesta sugerida
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">{answer}</p>
          </section>
        )}
      </main>
    </RequireAuth>
  );
}
