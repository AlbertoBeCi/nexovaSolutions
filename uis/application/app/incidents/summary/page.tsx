/**
 * NEXOVA SOLUTIONS - incidents/summary/page.tsx
 * Resumen de incidencias por estado, categoría, origen y sede.
 */

import type { Metadata } from "next";
import Link from "next/link";
import { SectionKicker, buttonStyles } from "../../_components/ui";
import { IncidentsSummaryPanel } from "../_components/incidents-summary-panel";

export const metadata: Metadata = {
  title: "Resumen de incidencias",
};

export default function IncidentsSummaryPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <SectionKicker index="02">Operativa · Resumen analítico</SectionKicker>
          <h1 className="sr-only">Resumen de incidencias</h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted">
            Totales del gestor centralizado de Nexova por estado, categoría, origen y sede.
          </p>
        </div>
        <Link href="/incidents" className={buttonStyles("secondary", "sm", "w-fit shrink-0")}>
          Ver listado
        </Link>
      </header>

      <IncidentsSummaryPanel />
    </main>
  );
}
