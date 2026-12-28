/**
 * NEXOVA SOLUTIONS - candidates/[id]/edit/page.tsx
 * Edición editorial de los datos personales/profesionales de un candidato existente.
 */

"use client";

import { Suspense, use, useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { getCandidateById, updateCandidate } from "../../../../services/api";
import type { Candidate } from "../../../../types/candidate";
import {
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  SectionKicker,
  Skeleton,
  SuccessBanner,
} from "../../../_components/ui";
import {
  CandidateFields,
  EMPTY_CANDIDATE_FIELDS,
  toCandidateInput,
} from "../../_components/candidate-fields";
import type { CandidateFieldsValue } from "../../_components/candidate-fields";

function toFieldsValue(candidate: Candidate): CandidateFieldsValue {
  return {
    name: candidate.name,
    email: candidate.email,
    phone: candidate.phone,
    position: candidate.position,
    linkedinUrl: candidate.linkedinUrl ?? "",
    resumeUrl: candidate.resumeUrl ?? "",
    yearsOfExperience: String(candidate.yearsOfExperience),
  };
}

interface LoadedCandidate {
  id: string;
  outcome: "found" | "not-found" | "error";
  candidate: Candidate | null;
  errorMessage: string | null;
}

function EditCandidateContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [loaded, setLoaded] = useState<LoadedCandidate | null>(null);
  const [loadedToken, setLoadedToken] = useState<number | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [fields, setFields] = useState<CandidateFieldsValue>(EMPTY_CANDIDATE_FIELDS);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
          setFields(toFieldsValue(candidate));
        }
        setLoadedToken(reloadToken);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoaded({
          id,
          outcome: "error",
          candidate: null,
          errorMessage: err instanceof Error ? err.message : "No se pudo cargar el candidato",
        });
        setLoadedToken(reloadToken);
      });

    return () => {
      cancelled = true;
    };
  }, [id, reloadToken]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updated = await updateCandidate(id, toCandidateInput(fields));
      setLoaded((prev) =>
        prev && prev.outcome === "found" ? { ...prev, candidate: updated } : prev
      );
      setFields(toFieldsValue(updated));
      setSuccessMessage("Los cambios se guardaron correctamente.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo actualizar el candidato");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href={`/candidates/${id}`}
        className="inline-flex w-fit items-center gap-1 rounded-sm font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        ← Volver a la ficha
      </Link>

      <div className="space-y-1">
        <SectionKicker index="01">Operativa · Edición de perfil</SectionKicker>
        <p className="text-sm text-muted">
          El estado y la etapa se actualizan desde los controles rápidos de la ficha.
        </p>
      </div>

      {loading ? (
        <Card padding="lg" className="space-y-4">
          <span className="sr-only">Cargando…</span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </Card>
      ) : null}

      {!loading && loaded.outcome === "error" ? (
        <ErrorState
          title="No se pudo cargar el candidato"
          message={loaded.errorMessage ?? "Error al consultar el expediente."}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      ) : null}

      {!loading && loaded.outcome === "not-found" ? (
        <EmptyState
          kicker="404 · Expediente"
          title="No se encontró el candidato."
          description="El perfil que intentas editar no existe."
          action={
            <Link href="/" className={buttonStyles("secondary", "sm")}>
              Volver al pipeline
            </Link>
          }
        />
      ) : null}

      {!loading && loaded.outcome === "found" ? (
        <>
          {successMessage ? <SuccessBanner message={successMessage} /> : null}
          {errorMessage ? (
            <ErrorState title="No se pudieron guardar los cambios" message={errorMessage} />
          ) : null}

          <Card padding="lg">
            <form onSubmit={handleSubmit} className="flex flex-col gap-6">
              <CandidateFields value={fields} onChange={setFields} disabled={submitting} />

              <div className="flex flex-wrap gap-3 border-t border-line pt-5">
                <button
                  type="submit"
                  disabled={submitting}
                  className={buttonStyles("primary", "md")}
                >
                  {submitting ? "Guardando…" : "Guardar cambios"}
                </button>

                <Link href={`/candidates/${id}`} className={buttonStyles("secondary", "md")}>
                  Cancelar
                </Link>
              </div>
            </form>
          </Card>
        </>
      ) : null}
    </main>
  );
}

export default function EditCandidatePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <Card padding="lg">
            <Skeleton className="h-32 w-full" />
          </Card>
        </div>
      }
    >
      <EditCandidateContent params={params} />
    </Suspense>
  );
}
