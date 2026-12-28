/**
 * NEXOVA SOLUTIONS - website/_components/site-header.tsx
 * Cabecera fija de la web pública con wordmark unificado, navegación
 * (Inicio, Servicios, Talento, Contacto), toggle claro/oscuro y CTA principal.
 */

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";
import { SiteNavigation } from "./site-navigation";
import { buttonStyles } from "./ui";

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onResize() {
      if (window.innerWidth >= 768) setOpen(false);
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg/95 backdrop-blur-md">
      <nav
        aria-label="Navegación principal"
        className="mx-auto grid h-16 max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-1.5 px-3 sm:gap-2 sm:px-6 md:flex md:justify-between md:gap-6 lg:px-8"
      >
        <button
          type="button"
          aria-controls="menu-movil"
          aria-expanded={open}
          aria-label={open ? "Cerrar menú de navegación" : "Abrir menú de navegación"}
          onClick={() => setOpen((v) => !v)}
          className="-ml-1 inline-flex min-h-10 min-w-10 items-center justify-center justify-self-start rounded-md p-2 text-ink transition-colors duration-150 hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:hidden"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            className="h-5 w-5"
            aria-hidden="true"
          >
            {open ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            ) : (
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
              />
            )}
          </svg>
        </button>

        <Link
          href="/"
          aria-label="Nexova, inicio"
          className="flex items-center gap-2 justify-self-center rounded-sm px-1 py-1 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:gap-2.5 sm:px-2 md:justify-self-auto"
        >
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent font-display text-sm font-bold text-accent-ink"
          >
            N
          </span>
          <span className="font-display text-base font-bold tracking-tight">Nexova</span>
          <span className="hidden font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted lg:inline">
            VLC · MIA
          </span>
        </Link>

        <div className="hidden items-center gap-7 md:flex">
          <SiteNavigation variant="desktop" />
        </div>

        <div className="flex items-center gap-1.5 justify-self-end sm:gap-2.5 md:justify-self-auto">
          <ThemeToggle />
          <Link
            href="/talento"
            className={buttonStyles("primary", "sm", "min-h-9 px-3 sm:px-4 sm:text-sm")}
          >
            <span className="sm:hidden">Talento</span>
            <span className="hidden sm:inline">Solicitar ahora</span>
          </Link>
        </div>
      </nav>

      {open && (
        <div id="menu-movil" className="border-t border-line bg-bg md:hidden">
          <div className="flex flex-col gap-1 px-4 py-4 sm:px-6">
            <SiteNavigation variant="mobile" onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </header>
  );
}
