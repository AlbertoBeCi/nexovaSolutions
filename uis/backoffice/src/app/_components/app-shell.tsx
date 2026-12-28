/**
 * NEXOVA SOLUTIONS - backoffice/_components/app-shell.tsx
 * Shell unificado de la plataforma interna ("Modo Operate"): sidebar fija agrupada
 * por dominio, topbar fina con título serif + contexto + toggle claro/oscuro +
 * acción primaria, y barra horizontal deslizable en móvil.
 */

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavLinks } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";
import { buttonStyles } from "./ui";

interface RouteMeta {
  title: string;
  context?: string;
  action?: { href: string; label: string };
}

function resolveRouteMeta(pathname: string): RouteMeta {
  if (pathname === "/candidates/new") {
    return {
      title: "Registrar candidato",
      context: "Operativa · Talento",
      action: { href: "/", label: "Ver pipeline" },
    };
  }
  if (pathname.endsWith("/edit") && pathname.startsWith("/candidates/")) {
    return {
      title: "Editar candidato",
      context: "Operativa · Talento",
    };
  }
  if (pathname.startsWith("/candidates/")) {
    return {
      title: "Ficha de candidato",
      context: "Operativa · Talento",
      action: { href: "/", label: "Volver al pipeline" },
    };
  }
  if (pathname.startsWith("/asistente")) {
    return {
      title: "Asistente comercial IA",
      context: "Inteligencia · RAG + Memoria",
    };
  }
  if (pathname.startsWith("/incidencias")) {
    return {
      title: "Analizador de incidencias",
      context: "Operativa · Control CSV",
    };
  }
  if (pathname.startsWith("/backoffice/inventory/orders/inbound")) {
    return {
      title: "Orden de entrada",
      context: "Valencia EUR · Miami USD",
      action: { href: "/backoffice/inventory/products", label: "Ver catálogo" },
    };
  }
  if (pathname.startsWith("/backoffice/inventory/orders/outbound")) {
    return {
      title: "Orden de salida",
      context: "Valencia EUR · Miami USD",
      action: { href: "/backoffice/inventory/products", label: "Ver catálogo" },
    };
  }
  if (pathname.startsWith("/backoffice/inventory/orders")) {
    return {
      title: "Historial de inventario",
      context: "Trazabilidad · Solo órdenes",
      action: { href: "/backoffice/inventory/orders/inbound", label: "Nueva entrada" },
    };
  }
  if (pathname.startsWith("/backoffice/inventory") || pathname.startsWith("/inventario")) {
    return {
      title: "Inventario de materiales",
      context: "Valencia EUR · Miami USD",
      action: { href: "/backoffice/inventory/orders/inbound", label: "Nueva entrada" },
    };
  }
  if (pathname.startsWith("/telemetry")) {
    return {
      title: "Telemetría técnica",
      context: "Analítica · UTC · Sin PII",
    };
  }
  if (pathname.startsWith("/reporting")) {
    return {
      title: "Desempeño de negocio",
      context: "Solo admin · EUR / USD",
    };
  }
  if (pathname.startsWith("/account/change-password")) {
    return {
      title: "Cambiar contraseña",
      context: "Cuenta · Seguridad",
    };
  }
  if (pathname.startsWith("/account")) {
    return {
      title: "Mi cuenta",
      context: "Sesión interna",
    };
  }
  if (pathname === "/login") {
    return {
      title: "Acceso al backoffice",
      context: "Nexova · Interno",
    };
  }
  if (pathname === "/register") {
    return {
      title: "Crear cuenta interna",
      context: "Nexova · Interno",
    };
  }
  return {
    title: "Pipeline de talento",
    context: "Operativa · Selección",
    action: { href: "/candidates/new", label: "Registrar candidato" },
  };
}

function Wordmark() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span
        aria-hidden="true"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent font-display text-sm font-bold text-accent-ink"
      >
        N
      </span>
      <span className="flex items-baseline gap-2">
        <span className="font-display text-base font-bold tracking-tight">Nexova</span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
          Backoffice
        </span>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const meta = resolveRouteMeta(pathname);

  return (
    <div className="flex min-h-full flex-col bg-bg text-ink md:flex-row">
      {/* Sidebar fija en escritorio */}
      <aside className="hidden w-64 shrink-0 flex-col gap-6 border-r border-line bg-sidebar px-3.5 py-5 md:sticky md:top-0 md:flex md:h-screen md:overflow-y-auto">
        <div className="border-b border-line px-1 pb-4">
          <Wordmark />
        </div>
        <NavLinks orientation="vertical" />
      </aside>

      {/* Columna principal: topbar fina + contenido */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header móvil */}
        <header className="sticky top-0 z-30 flex flex-col gap-2.5 border-b border-line bg-sidebar/95 px-4 py-3 backdrop-blur-sm md:hidden">
          <div className="flex items-center justify-between gap-2">
            <Wordmark />
            <ThemeToggle />
          </div>
          <NavLinks orientation="horizontal" />
        </header>

        {/* Topbar fina en escritorio */}
        <header className="sticky top-0 z-20 hidden h-14 items-center justify-between gap-4 border-b border-line bg-bg/95 px-6 backdrop-blur-sm md:flex">
          <div className="flex min-w-0 items-center gap-3">
            <span className="truncate font-display text-lg font-bold tracking-tight text-ink">
              {meta.title}
            </span>
            {meta.context ? (
              <span className="shrink-0 rounded-sm border border-line bg-bg-alt/80 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
                {meta.context}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <ThemeToggle />
            {meta.action ? (
              <Link href={meta.action.href} className={buttonStyles("primary", "sm")}>
                {meta.action.label}
              </Link>
            ) : null}
          </div>
        </header>

        {/* Barra de contexto compacta en móvil */}
        <div className="flex items-center justify-between gap-2 border-b border-line bg-bg px-4 py-2 md:hidden">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-ink">{meta.title}</p>
            {meta.context ? (
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                {meta.context}
              </p>
            ) : null}
          </div>
          {meta.action ? (
            <Link
              href={meta.action.href}
              className={`${buttonStyles("primary", "sm")} shrink-0`}
            >
              {meta.action.label}
            </Link>
          ) : null}
        </div>

        {/* Cada página aporta su propio <main>, así que aquí solo envolvemos. */}
        <div id="contenido" className="min-w-0 flex-1">
          {children}
        </div>
      </div>
    </div>
  );
}
