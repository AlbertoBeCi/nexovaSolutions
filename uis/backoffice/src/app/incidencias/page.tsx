/**
 * NEXOVA SOLUTIONS - incidencias/page.tsx
 * Analizador editorial de tickets de soporte en CSV.
 */

"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { RequireAuth } from "../_components/require-auth";
import { buttonStyles, ErrorState, SectionKicker, Skeleton } from "../_components/ui";
import { analyzeIncidentsCsv, downloadIncidentsResultsCsv } from "../../services/incidents-api";
import type { IncidentsAnalysisSummary } from "../../types/incidents";
import { CsvUploader } from "./_components/csv-uploader";

const AnalysisSummaryView = dynamic(
  () => import("./_components/analysis-summary").then((module) => module.AnalysisSummaryView),
  {
    loading: () => (
      <p role="status" aria-live="polite" className="text-sm text-muted">
        Preparando el resumen del análisis…
      </p>
    ),
  }
);

export default function IncidenciasPage() {
  return (
    <RequireAuth>
      <IncidenciasView />
    </RequireAuth>
  );
}

function IncidenciasView() {
  const [summary, setSummary] = useState<IncidentsAnalysisSummary | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleFileSelected(file: File) {
    setAnalyzing(true);
    setErrorMessage(null);

    try {
      const result = await analyzeIncidentsCsv(file);
      setSummary(result);
    } catch (err) {
      setSummary(null);
      setErrorMessage(err instanceof Error ? err.message : "No se pudo analizar el archivo.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    setErrorMessage(null);

    try {
      await downloadIncidentsResultsCsv();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "No se pudo exportar el resultado del análisis."
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <SectionKicker index="02">Operativa · 7 reglas · 5 categorías · 3 estados</SectionKicker>
          <p className="max-w-2xl text-sm text-muted">
            Sube el CSV de tickets de soporte exportado del helpdesk para validar la calidad de los
            datos y consultar métricas agregadas sin exponer correos de clientes.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={exporting || !summary}
          title={!summary ? "Analiza un archivo primero para poder exportarlo" : undefined}
          className={buttonStyles("primary", "md", "w-fit shrink-0")}
        >
          {exporting ? "Exportando…" : "Exportar resultados a CSV"}
        </button>
      </div>

      <CsvUploader onFileSelected={handleFileSelected} disabled={analyzing} />

      {analyzing ? (
        <div
          role="status"
          aria-live="polite"
          className="space-y-3 rounded-md border border-line bg-surface p-5"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent">
            Analizando archivo…
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      ) : null}

      {errorMessage ? (
        <ErrorState title="No se pudo procesar el análisis" message={errorMessage} />
      ) : null}

      {!analyzing && summary ? <AnalysisSummaryView summary={summary} /> : null}
    </main>
  );
}
