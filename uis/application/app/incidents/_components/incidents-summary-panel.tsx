/**
 * NEXOVA SOLUTIONS - incidents/_components/incidents-summary-panel.tsx
 * Totales por estado, categoría, origen y sede (GET /api/incidents/summary).
 * Estados de carga y error propios y aislados: un fallo aquí no rompe el
 * resto de la página (la cabecera y la navegación siguen intactas).
 */

"use client";

import { useEffect, useState } from "react";
import { Card, ErrorState, SectionKicker, Skeleton } from "@/app/_components/ui";
import { getIncidentsSummary } from "@/lib/incidents-api";
import {
  INCIDENT_BRANCHES,
  INCIDENT_BRANCH_LABELS,
  INCIDENT_CATEGORIES,
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_ORIGINS,
  INCIDENT_ORIGIN_LABELS,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_LABELS,
  type IncidentSummary,
} from "@/types/incident";

interface QueryResult {
  key: number;
  data: IncidentSummary | null;
  errorMessage: string | null;
}

function SummaryCard({
  index,
  kicker,
  title,
  rows,
}: {
  index: string;
  kicker: string;
  title: string;
  rows: { label: string; count: number }[];
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="space-y-1 border-b border-line pb-3">
        <SectionKicker index={index}>{kicker}</SectionKicker>
        <h2 className="font-display text-lg font-bold tracking-tight text-ink">{title}</h2>
      </div>
      <ul className="flex flex-col gap-2.5">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">{row.label}</span>
            <span className="font-mono text-sm font-medium text-ink tabular-nums">
              {row.count}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between border-t border-line pt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
        <span>Total</span>
        <span className="text-sm font-semibold text-ink tabular-nums">{total}</span>
      </div>
    </Card>
  );
}

function SummarySkeleton() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4 sm:grid-cols-2">
      <span className="sr-only">Cargando resumen…</span>
      {Array.from({ length: 4 }).map((_, idx) => (
        <Card key={idx} padding="md" className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-5 w-36" />
          <div className="space-y-2 border-t border-line pt-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function IncidentsSummaryPanel() {
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<QueryResult | null>(null);
  // Sin estado "loading" propio: es "true" mientras la ultima respuesta
  // guardada no sea la de este reloadToken (mismo patron que
  // suppliers-directory.tsx). Evita tener que poner loading=true a mano al
  // reintentar, que el lint de este repo bloquea dentro de un efecto.
  const loading = result?.key !== reloadToken;

  useEffect(() => {
    let cancelled = false;

    getIncidentsSummary()
      .then((data) => {
        if (!cancelled) setResult({ key: reloadToken, data, errorMessage: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            key: reloadToken,
            data: null,
            errorMessage: err instanceof Error ? err.message : "No se pudo cargar el resumen.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  if (loading && !result) {
    return <SummarySkeleton />;
  }

  if (!loading && (result?.errorMessage || !result?.data)) {
    return (
      <ErrorState
        title="No se pudo cargar el resumen de incidencias"
        message={result?.errorMessage ?? "No se pudo cargar el resumen."}
        onRetry={() => setReloadToken((token) => token + 1)}
      />
    );
  }

  if (!result?.data) {
    return <SummarySkeleton />;
  }

  const { data } = result;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SummaryCard
        index="01"
        kicker="Desglose · Ciclo"
        title="Por estado"
        rows={INCIDENT_STATUSES.map((status) => ({
          label: INCIDENT_STATUS_LABELS[status],
          count: data.status[status],
        }))}
      />
      <SummaryCard
        index="02"
        kicker="Desglose · Tipo"
        title="Por categoría"
        rows={INCIDENT_CATEGORIES.map((category) => ({
          label: INCIDENT_CATEGORY_LABELS[category],
          count: data.category[category],
        }))}
      />
      <SummaryCard
        index="03"
        kicker="Desglose · Canal"
        title="Por origen"
        rows={INCIDENT_ORIGINS.map((origin) => ({
          label: INCIDENT_ORIGIN_LABELS[origin],
          count: data.origin[origin],
        }))}
      />
      <SummaryCard
        index="04"
        kicker="Desglose · Oficina"
        title="Por sede"
        rows={INCIDENT_BRANCHES.map((branch) => ({
          label: INCIDENT_BRANCH_LABELS[branch],
          count: data.branch[branch],
        }))}
      />
    </div>
  );
}
