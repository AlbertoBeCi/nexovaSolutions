/**
 * NEXOVA SOLUTIONS - candidates/[id]/page.tsx
 * Ficha editorial de candidato con badge de estado, cambio rápido de estado/etapa
 * y panel diferido de notas internas.
 */

"use client";

import { Suspense, use, useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Badge,
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  SectionKicker,
  Skeleton,
  type BadgeTone,
} from "../../_components/ui";
import { CandidateSelect, STAGE_OPTIONS, STATUS_OPTIONS } from "../_components/candidate-select";
import {
  getCandidateById,
  getCandidateResourceUrls,
  updateCandidateStatusStage,
} from "../../../services/api";
import {
  Candidate,
  CandidateStage,
  CandidateStatus,
  stageLabels,
  statusLabels,
} from "../../../types/candidate";

const STATUS_TONES: Record<CandidateStatus, BadgeTone> = {
  received: "info",
  in_progress: "warning",
  selected: "success",
  discarded: "danger",
};

const LazyCandidateNotesPanel = dynamic(
  () =>
    import("../_components/candidate-notes-panel").then((module) => module.CandidateNotesPanel),
  {
    loading: () => (
      <p role="status" aria-live="polite" className="mt-3 text-sm text-muted">
        Preparando las notas internas…
      </p>
    ),
  }
);

function toSafeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("es-ES", { year: "numeric", month: "long", day: "numeric" });
}

interface LoadedData {
  id: string;
  outcome: "found" | "not-found" | "error";
  candidate: Candidate | null;
  errorMessage: string | null;
}

function CandidateDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const resources = getCandidateResourceUrls(id);

  const [loaded, setLoaded] = useState<LoadedData | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [savingField, setSavingField] = useState<"status" | "stage" | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [loadedToken, setLoadedToken] = useState<number | null>(null);
  const loading = loaded === null || loaded.id !== id || loadedToken !== reloadToken;

  useEffect(() => {
    let cancelled = false;

    getCandidateById(id)
      .then((candidate) => {
        if (cancelled) return;
        if (candidate === null) {
          setLoaded({ id, outcome: "not-found", candidate: null, errorMessage: null });
        } else {
          setLoaded({ id, outcome: "found", candidate, errorMessage: null });
        }
        setLoadedToken(reloadToken);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoaded({
          id,
          outcome: "error",
          candidate: null,
          errorMessage:
            err instanceof Error ? err.message : "No se pudo cargar la información del candidato",
        });
        setLoadedToken(reloadToken);
      });

    return () => {
      cancelled = true;
    };
  }, [id, reloadToken]);

  async function handleStatusChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextStatus = event.target.value as CandidateStatus;
    setSavingField("status");
    setActionError(null);

    try {
      const updated = await updateCandidateStatusStage(id, { status: nextStatus });
      setLoaded((prev) =>
        prev && prev.outcome === "found" ? { ...prev, candidate: updated } : prev
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo actualizar el estado del candidato"
      );
    } finally {
      setSavingField(null);
    }
  }

  async function handleStageChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextStage = event.target.value as CandidateStage;
    setSavingField("stage");
    setActionError(null);

    try {
      const updated = await updateCandidateStatusStage(id, { stage: nextStage });
      setLoaded((prev) =>
        prev && prev.outcome === "found" ? { ...prev, candidate: updated } : prev
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo actualizar la etapa del candidato"
      );
    } finally {
      setSavingField(null);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <link rel="preload" as="fetch" href={resources.candidate} crossOrigin="anonymous" />
      <link rel="preload" as="fetch" href={resources.notes} crossOrigin="anonymous" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-1 rounded-sm font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          ← Volver al listado
        </Link>

        {!loading && loaded.outcome === "found" ? (
          <Link href={`/candidates/${id}/edit`} className={buttonStyles("secondary", "sm")}>
            Editar candidato
          </Link>
        ) : null}
      </div>

      {loading ? (
        <Card padding="lg" className="space-y-4">
          <span className="sr-only">Cargando…</span>
          <Skeleton className="h-7 w-2/5" />
          <Skeleton className="h-4 w-1/4" />
          <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </Card>
      ) : null}

      {!loading && loaded.outcome === "error" ? (
        <ErrorState
          title="No se pudo cargar la ficha"
          message={loaded.errorMessage ?? "Error inesperado al consultar el candidato."}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      ) : null}

      {!loading && loaded.outcome === "not-found" ? (
        <EmptyState
          kicker="404 · Expediente"
          title="No se encontró el candidato."
          description="El expediente solicitado no existe o ha sido retirado del pipeline."
          action={
            <Link href="/" className={buttonStyles("secondary", "sm")}>
              Volver al pipeline
            </Link>
          }
        />
      ) : null}

      {!loading && loaded.outcome === "found" && loaded.candidate ? (
        <>
          <Card padding="lg">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
              <div className="space-y-1">
                <SectionKicker index="EXP.">Expediente de candidatura</SectionKicker>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                  {loaded.candidate.name}
                </h1>
                <p className="text-sm text-muted">{loaded.candidate.position}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={STATUS_TONES[loaded.candidate.status]}>
                  {statusLabels[loaded.candidate.status]}
                </Badge>
                <Badge tone="neutral" mono>
                  {stageLabels[loaded.candidate.stage]}
                </Badge>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  Email
                </dt>
                <dd className="mt-1 text-sm text-ink">{loaded.candidate.email}</dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  Teléfono
                </dt>
                <dd className="mt-1 font-mono text-sm text-ink tabular-nums">
                  {loaded.candidate.phone}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  LinkedIn
                </dt>
                <dd className="mt-1 text-sm">
                  {toSafeHttpUrl(loaded.candidate.linkedinUrl) ? (
                    <a
                      href={toSafeHttpUrl(loaded.candidate.linkedinUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-accent underline underline-offset-4 hover:text-accent-strong"
                    >
                      Ver perfil
                    </a>
                  ) : (
                    <span className="text-muted">No disponible</span>
                  )}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  CV
                </dt>
                <dd className="mt-1 text-sm">
                  {toSafeHttpUrl(loaded.candidate.resumeUrl) ? (
                    <a
                      href={toSafeHttpUrl(loaded.candidate.resumeUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-accent underline underline-offset-4 hover:text-accent-strong"
                    >
                      Ver CV
                    </a>
                  ) : (
                    <span className="text-muted">No disponible</span>
                  )}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  Años de experiencia
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium text-ink tabular-nums">
                  {loaded.candidate.yearsOfExperience}
                </dd>
              </div>

              <div>
                <dt className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
                  Fecha de aplicación
                </dt>
                <dd className="mt-1 font-mono text-sm text-ink tabular-nums">
                  {formatDate(loaded.candidate.createdAt)}
                </dd>
              </div>
            </dl>
          </Card>

          <Card padding="md" className="space-y-4">
            <SectionKicker>Controles rápidos</SectionKicker>

            {actionError ? (
              <ErrorState title="No se pudo guardar el cambio" message={actionError} />
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <CandidateSelect
                label={<>Estado {savingField === "status" && "(guardando...)"}</>}
                options={STATUS_OPTIONS}
                id="candidate-status"
                value={loaded.candidate.status}
                onChange={handleStatusChange}
                disabled={savingField !== null}
              />

              <CandidateSelect
                label={<>Etapa {savingField === "stage" && "(guardando...)"}</>}
                options={STAGE_OPTIONS}
                id="candidate-stage"
                value={loaded.candidate.stage}
                onChange={handleStageChange}
                disabled={savingField !== null}
              />
            </div>
          </Card>

          <div>
            <button
              type="button"
              aria-expanded={showNotes}
              aria-controls="candidate-notes-panel"
              onClick={() => setShowNotes((shown) => !shown)}
              className={buttonStyles("secondary", "md")}
            >
              {showNotes ? "Ocultar notas internas" : "Ver notas internas"}
            </button>
            {showNotes ? <LazyCandidateNotesPanel candidateId={id} /> : null}
          </div>
        </>
      ) : null}
    </main>
  );
}

export default function CandidateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
          <Card padding="lg" className="space-y-4">
            <Skeleton className="h-7 w-2/5" />
            <Skeleton className="h-24 w-full" />
          </Card>
        </div>
      }
    >
      <CandidateDetailContent params={params} />
    </Suspense>
  );
}
