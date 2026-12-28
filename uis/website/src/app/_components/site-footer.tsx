/**
 * NEXOVA SOLUTIONS - website/_components/site-footer.tsx
 * Pie de página editorial con sedes de Valencia (EUR) y Miami (USD),
 * correo contacto@nexova.com, enlaces corporativos y redes sociales.
 */

import Link from "next/link";

export function SiteFooter() {
  return (
    <footer
      id="contacto"
      aria-label="Pie de página"
      className="border-t border-line bg-bg-alt px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.25fr_1.75fr]">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent font-display text-sm font-bold text-accent-ink"
              >
                N
              </span>
              <span className="font-display text-lg font-bold tracking-tight text-ink">Nexova</span>
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
                VLC · MIA
              </span>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Consultora de recursos humanos y adquisición de talento con más de 10 años ayudando a
              empresas de tecnología, retail y servicios financieros en España y Estados Unidos.
            </p>
            <p className="pt-1 text-sm">
              <a
                href="mailto:contacto@nexova.com"
                className="font-mono text-xs font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                contacto@nexova.com
              </a>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <address className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 text-sm not-italic">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <strong className="font-display text-sm font-bold text-ink">
                    Valencia, España
                  </strong>
                  <span className="rounded-sm border border-line bg-bg-alt px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-muted">
                    EUR
                  </span>
                </div>
                <p className="pt-1 text-muted">
                  Av. de Francia 12, 46023
                  <br />
                  Valencia, España
                </p>
              </div>
              <a
                href="tel:+34960123456"
                className="inline-flex w-fit items-center font-mono text-xs font-medium text-accent tabular-nums hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                +34 960 123 456
              </a>
            </address>

            <address className="flex flex-col justify-between gap-4 rounded-md border border-line bg-surface p-5 text-sm not-italic">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                  <strong className="font-display text-sm font-bold text-ink">
                    Miami, Florida (EE. UU.)
                  </strong>
                  <span className="rounded-sm border border-line bg-bg-alt px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-muted">
                    USD
                  </span>
                </div>
                <p className="pt-1 text-muted">
                  1450 Brickell Ave, Suite 900
                  <br />
                  Miami, FL 33131
                </p>
              </div>
              <a
                href="tel:+13055550191"
                className="inline-flex w-fit items-center font-mono text-xs font-medium text-accent tabular-nums hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                +1 305 555 0191
              </a>
            </address>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-5 border-t border-line pt-7 sm:flex-row sm:items-center">
          <nav aria-label="Enlaces corporativos" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link
              href="/#inicio"
              className="rounded-sm py-0.5 font-medium text-muted transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Inicio
            </Link>
            <Link
              href="/#servicios"
              className="rounded-sm py-0.5 font-medium text-muted transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Servicios
            </Link>
            <Link
              href="/talento"
              className="rounded-sm py-0.5 font-medium text-muted transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Talento
            </Link>
            <Link
              href="/#por-que-nexova"
              className="rounded-sm py-0.5 font-medium text-muted transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Por qué Nexova
            </Link>
          </nav>

          <div className="flex flex-col gap-2 text-xs text-muted sm:items-end">
            <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.1em]">
              <a
                href="https://linkedin.com/company/nexova"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                LinkedIn
              </a>
              <span aria-hidden="true" className="text-line">
                /
              </span>
              <a
                href="https://instagram.com/nexova"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Instagram
              </a>
            </div>
            <p>© 2025 Nexova. Todos los derechos reservados.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
