/**
 * NEXOVA SOLUTIONS - application/page.tsx
 * Vista de entrada de la aplicación de operaciones: acceso a sus módulos.
 */

import Link from "next/link";
import { Badge, SectionKicker } from "./_components/ui";

const MODULES = [
  {
    index: "01",
    href: "/suppliers",
    kicker: "Proveedores · Contratos",
    badge: "EUR · USD",
    title: "Directorio de proveedores",
    description:
      "Consulta los proveedores de las sedes de Valencia y Miami, sus tarifas mensuales y el estado de cada contrato.",
  },
  {
    index: "02",
    href: "/incidents/new",
    kicker: "Mesa de control · Alta",
    badge: "Trazable",
    title: "Registrar incidencia",
    description:
      "Da de alta una incidencia en el gestor centralizado: fallos técnicos, quejas de clientes, incumplimientos de SLA y más.",
  },
  {
    index: "03",
    href: "/incidents",
    kicker: "Incidencias · Listado",
    badge: "Ciclo activo",
    title: "Incidencias",
    description:
      "Consulta y filtra las incidencias registradas por estado, origen y sede, y gestiona su ciclo de vida.",
  },
  {
    index: "04",
    href: "/incidents/summary",
    kicker: "Incidencias · Agregados",
    badge: "Lectura rápida",
    title: "Resumen de incidencias",
    description: "Totales de incidencias por estado, categoría, origen y sede.",
  },
] as const;

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-2 border-b border-line pb-5">
        <SectionKicker index="00">Nexova · Operaciones internas</SectionKicker>
        <h1 className="sr-only">Operaciones</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Herramientas internas para el equipo de operaciones de Nexova: gestión de contratos con
          proveedores (España en EUR y Estados Unidos en USD) y control centralizado de
          incidencias.
        </p>
      </header>

      <ul className="grid gap-4 sm:grid-cols-2">
        {MODULES.map((module) => (
          <li key={module.href}>
            <Link
              href={module.href}
              className="group flex h-full flex-col justify-between gap-4 rounded-md border border-line bg-surface p-6 transition-colors duration-150 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <SectionKicker index={module.index}>{module.kicker}</SectionKicker>
                  <Badge tone="neutral" mono>
                    {module.badge}
                  </Badge>
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-lg font-bold tracking-tight text-ink transition-colors duration-150 group-hover:text-accent">
                    {module.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-muted">{module.description}</p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 border-t border-line pt-3 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-accent">
                Abrir módulo
                <span aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5">
                  →
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
