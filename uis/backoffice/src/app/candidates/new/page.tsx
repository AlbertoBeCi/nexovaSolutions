/**
 * NEXOVA SOLUTIONS - candidates/new/page.tsx
 * Alta editorial de un candidato nuevo en el pipeline.
 */

"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { createCandidate, updateCandidateStatusStage } from "../../../services/api";
import type { CandidateStage, CandidateStatus } from "../../../types/candidate";
import { buttonStyles, Card, ErrorState, SectionKicker } from "../../_components/ui";
import { CandidateSelect, STAGE_OPTIONS, STATUS_OPTIONS } from "../_components/candidate-select";
import {
  CandidateFields,
  EMPTY_CANDIDATE_FIELDS,
  toCandidateInput,
} from "../_components/candidate-fields";
import type { CandidateFieldsValue } from "../_components/candidate-fields";

const DEFAULT_STATUS: CandidateStatus = "received";
const DEFAULT_STAGE: CandidateStage = "pending";

export default function NewCandidatePage() {
  const [fields, setFields] = useState<CandidateFieldsValue>(EMPTY_CANDIDATE_FIELDS);
  const [status, setStatus] = useState<CandidateStatus>(DEFAULT_STATUS);
  const [stage, setStage] = useState<CandidateStage>(DEFAULT_STAGE);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setCreatedId(null);

    try {
      const created = await createCandidate(toCandidateInput(fields));
      const finalCandidate =
        status !== created.status || stage !== created.stage
          ? await updateCandidateStatusStage(created.id, { status, stage })
          : created;

      setCreatedId(finalCandidate.id);
      setSuccessMessage(`Candidato "${finalCandidate.name}" creado correctamente.`);
      setFields(EMPTY_CANDIDATE_FIELDS);
      setStatus(DEFAULT_STATUS);
      setStage(DEFAULT_STAGE);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo crear el candidato");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/"
        className="inline-flex w-fit items-center gap-1 rounded-sm font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        ← Volver al listado
      </Link>

      <div className="space-y-1">
        <SectionKicker index="01">Operativa · Alta en pipeline</SectionKicker>
        <p className="text-sm text-muted">
          Registra los datos del candidato y asigna su estado y etapa inicial.
        </p>
      </div>

      {successMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-status-ok-line bg-status-ok-bg px-4 py-3 text-sm font-medium text-status-ok-ink"
        >
          <span>{successMessage}</span>
          {createdId ? (
            <Link href={`/candidates/${createdId}`} className="font-semibold underline underline-offset-4">
              Ver ficha →
            </Link>
          ) : null}
        </div>
      ) : null}

      {errorMessage ? (
        <ErrorState title="No se pudo registrar el candidato" message={errorMessage} />
      ) : null}

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          <CandidateFields value={fields} onChange={setFields} disabled={submitting} />

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-5 sm:grid-cols-2">
            <CandidateSelect
              label="Estado inicial"
              options={STATUS_OPTIONS}
              id="candidate-initial-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as CandidateStatus)}
              disabled={submitting}
            />

            <CandidateSelect
              label="Etapa inicial"
              options={STAGE_OPTIONS}
              id="candidate-initial-stage"
              value={stage}
              onChange={(event) => setStage(event.target.value as CandidateStage)}
              disabled={submitting}
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={submitting}
              className={buttonStyles("primary", "md")}
            >
              {submitting ? "Guardando…" : "Registrar candidato"}
            </button>
            <Link href="/" className={buttonStyles("secondary", "md")}>
              Cancelar
            </Link>
          </div>
        </form>
      </Card>
    </main>
  );
}
