/**
 * NEXOVA SOLUTIONS - app/page.tsx
 * Listado editorial de candidatos (Pipeline de talento) con filtros en URL,
 * badges semánticos cálidos, estados completos (skeleton, vacío, error con Reintentar)
 * y tabla adaptable que se apila bajo 600 px.
 */

"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { getCandidates } from "../services/api";
import {
  Badge,
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  FIELD_BASE_CLASS,
  ResponsiveTable,
  SectionKicker,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
  TableSkeleton,
  type BadgeTone,
} from "./_components/ui";
import { CandidateSelect, STAGE_OPTIONS, STATUS_OPTIONS } from "./candidates/_components/candidate-select";
import {
  Candidate,
  CandidateStage,
  CandidateStatus,
  stageLabels,
  statusLabels,
} from "../types/candidate";

const SEARCH_DEBOUNCE_MS = 300;

const STATUS_TONES: Record<CandidateStatus, BadgeTone> = {
  received: "info",
  in_progress: "warning",
  selected: "success",
  discarded: "danger",
};

function isCandidateStatus(value: string): value is CandidateStatus {
  return value in statusLabels;
}

function isCandidateStage(value: string): value is CandidateStage {
  return value in stageLabels;
}

interface CandidatesQueryResult {
  key: string;
  status: "success" | "error";
  candidates: Candidate[];
  errorMessage: string | null;
}

function CandidatesPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlSearch = searchParams.get("search") ?? "";
  const urlStatus = searchParams.get("status");
  const urlStage = searchParams.get("stage");
  const status = urlStatus && isCandidateStatus(urlStatus) ? urlStatus : "";
  const stage = urlStage && isCandidateStage(urlStage) ? urlStage : "";

  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = JSON.stringify({ search: urlSearch, status, stage, reloadToken });

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [queryResult, setQueryResult] = useState<CandidatesQueryResult | null>(null);

  const loading = queryResult === null || queryResult.key !== requestKey;
  const candidates = !loading && queryResult.status === "success" ? queryResult.candidates : [];
  const error = !loading && queryResult.status === "error" ? queryResult.errorMessage : null;
  const hasFilters = Boolean(urlSearch || status || stage);

  const updateFilters = useCallback(
    (nextSearch: string, nextStatus: string, nextStage: string) => {
      const params = new URLSearchParams();
      if (nextSearch) params.set("search", nextSearch);
      if (nextStatus) params.set("status", nextStatus);
      if (nextStage) params.set("stage", nextStage);

      const queryString = params.toString();
      router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  useEffect(() => {
    if (searchInput === urlSearch) return;

    const timeoutId = setTimeout(() => {
      updateFilters(searchInput, status, stage);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeoutId);
  }, [searchInput, urlSearch, status, stage, updateFilters]);

  useEffect(() => {
    let cancelled = false;

    getCandidates({
      search: urlSearch || undefined,
      status: status || undefined,
      stage: stage || undefined,
    })
      .then((data) => {
        if (!cancelled) {
          setQueryResult({ key: requestKey, status: "success", candidates: data, errorMessage: null });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setQueryResult({
            key: requestKey,
            status: "error",
            candidates: [],
            errorMessage:
              err instanceof Error ? err.message : "No se pudo cargar la lista de candidatos",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, urlSearch, status, stage]);

  function handleStatusChange(event: ChangeEvent<HTMLSelectElement>) {
    updateFilters(searchInput, event.target.value, stage);
  }

  function handleStageChange(event: ChangeEvent<HTMLSelectElement>) {
    updateFilters(searchInput, status, event.target.value);
  }

  function clearFilters() {
    setSearchInput("");
    updateFilters("", "", "");
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <SectionKicker index="01">Operativa · Seguimiento de selección</SectionKicker>
          <p className="text-sm text-muted">
            Filtra candidaturas activas por texto, estado o etapa del proceso.
          </p>
        </div>
        {!loading && !error ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted tabular-nums">
            {candidates.length} {candidates.length === 1 ? "candidato" : "candidatos"}
          </p>
        ) : null}
      </div>

      <Card padding="sm" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="candidate-search" className="sr-only">
            Buscar por nombre o correo
          </label>
          <input
            id="candidate-search"
            type="text"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Buscar por nombre o correo…"
            className={FIELD_BASE_CLASS}
          />
        </div>

        <CandidateSelect
          id="candidate-filter-status"
          label="Filtrar por estado"
          hideLabel
          options={STATUS_OPTIONS}
          emptyLabel="Todos los estados"
          value={status}
          onChange={handleStatusChange}
        />

        <CandidateSelect
          id="candidate-filter-stage"
          label="Filtrar por etapa"
          hideLabel
          options={STAGE_OPTIONS}
          emptyLabel="Todas las etapas"
          value={stage}
          onChange={handleStageChange}
        />
      </Card>

      {loading ? <TableSkeleton rows={6} columns={5} label="Cargando candidatos…" /> : null}

      {!loading && error ? (
        <ErrorState
          title="No se pudo cargar el pipeline"
          message={error}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      ) : null}

      {!loading && !error && candidates.length === 0 ? (
        <EmptyState
          kicker={hasFilters ? "Sin coincidencias" : "Pipeline vacío"}
          title="No se encontraron candidatos."
          description={
            hasFilters
              ? "Prueba a limpiar los filtros o cambiar el término de búsqueda."
              : "Registra el primer perfil para iniciar el seguimiento en el pipeline."
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className={buttonStyles("secondary", "sm")}
              >
                Limpiar filtros
              </button>
            ) : (
              <Link href="/candidates/new" className={buttonStyles("primary", "sm")}>
                Registrar candidato
              </Link>
            )
          }
        />
      ) : null}

      {!loading && !error && candidates.length > 0 ? (
        <ResponsiveTable
          captionId="pipeline-table-caption"
          caption="Listado de candidatos en el pipeline de selección"
        >
          <thead>
            <tr>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Nombre
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Puesto
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Estado
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Etapa
              </th>
              <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
                Ficha
              </th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((candidate) => (
              <tr
                key={candidate.id}
                className="transition-colors duration-150 hover:bg-bg-alt/40"
              >
                <th scope="row" className={`${TABLE_CELL_CLASS} font-semibold text-ink`}>
                  {candidate.name}
                </th>
                <td data-label="Puesto" className={`${TABLE_CELL_CLASS} text-muted`}>
                  {candidate.position}
                </td>
                <td data-label="Estado" className={TABLE_CELL_CLASS}>
                  <Badge tone={STATUS_TONES[candidate.status]}>
                    {statusLabels[candidate.status]}
                  </Badge>
                </td>
                <td data-label="Etapa" className={`${TABLE_CELL_CLASS} text-muted`}>
                  {stageLabels[candidate.stage]}
                </td>
                <td data-label="Ficha" className={`${TABLE_CELL_CLASS} text-right whitespace-nowrap`}>
                  <Link
                    href={`/candidates/${candidate.id}`}
                    className="rounded-sm font-medium text-accent underline-offset-4 transition-colors duration-150 hover:text-accent-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    Ver ficha →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      ) : null}
    </main>
  );
}

export default function CandidatesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <TableSkeleton rows={6} columns={5} label="Cargando candidatos…" />
        </div>
      }
    >
      <CandidatesPageContent />
    </Suspense>
  );
}
