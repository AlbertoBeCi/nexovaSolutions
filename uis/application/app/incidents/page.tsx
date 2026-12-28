/**
 * NEXOVA SOLUTIONS - incidents/page.tsx
 * Panel de incidencias. La cabecera se prerenderiza; el listado usa
 * useSearchParams (filtros en la URL), así que va dentro de un Suspense.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SectionKicker, TableSkeleton, buttonStyles } from "../_components/ui";
import { IncidentsPanel } from "./_components/incidents-panel";

export const metadata: Metadata = {
  title: "Incidencias",
};

export default function IncidentsPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <SectionKicker index="02">Operativa · Gestor centralizado</SectionKicker>
          <h1 className="sr-only">Incidencias</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted">
            Incidencias del gestor centralizado de Nexova, con filtros por estado, origen y sede y
            cambio de estado optimista.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link href="/incidents/summary" className={buttonStyles("secondary", "sm")}>
            Ver resumen
          </Link>
        </div>
      </header>

      <Suspense fallback={<TableSkeleton rows={6} columns={6} label="Cargando incidencias…" />}>
        <IncidentsPanel />
      </Suspense>
    </main>
  );
}
