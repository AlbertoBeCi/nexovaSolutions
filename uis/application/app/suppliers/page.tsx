/**
 * NEXOVA SOLUTIONS - suppliers/page.tsx
 * Directorio de proveedores. La cabecera se prerenderiza; el directorio usa
 * useSearchParams (filtros en la URL), así que va dentro de un Suspense.
 */

import type { Metadata } from "next";
import { Suspense } from "react";
import { SectionKicker, TableSkeleton } from "../_components/ui";
import { SuppliersDirectory } from "./_components/suppliers-directory";

export const metadata: Metadata = {
  title: "Proveedores",
};

export default function SuppliersPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-2 border-b border-line pb-5">
        <SectionKicker index="03">Operativa · España EUR · EE. UU. USD</SectionKicker>
        <h1 className="sr-only">Directorio de proveedores</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Proveedores con contrato en España (EUR) y Estados Unidos (USD), sus tarifas mensuales y
          su estado. Cada moneda se gestiona de forma independiente sin conversiones.
        </p>
      </header>

      <Suspense fallback={<TableSkeleton rows={5} columns={6} label="Cargando proveedores…" />}>
        <SuppliersDirectory />
      </Suspense>
    </main>
  );
}
