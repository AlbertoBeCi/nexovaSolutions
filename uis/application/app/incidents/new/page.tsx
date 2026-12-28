/**
 * NEXOVA SOLUTIONS - incidents/new/page.tsx
 * Registro de una incidencia nueva.
 */

import type { Metadata } from "next";
import { SectionKicker } from "../../_components/ui";
import { IncidentForm } from "../_components/incident-form";

export const metadata: Metadata = {
  title: "Registrar incidencia",
};

export default function NewIncidentPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-2 border-b border-line pb-5">
        <SectionKicker index="02">Operativa · Alta de incidencia</SectionKicker>
        <h1 className="sr-only">Registrar incidencia</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Registra una incidencia en el gestor centralizado de Nexova. El estado inicial siempre es
          «Abierta».
        </p>
      </header>

      <IncidentForm />
    </main>
  );
}
