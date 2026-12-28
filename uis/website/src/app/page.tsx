/**
 * NEXOVA SOLUTIONS - website/page.tsx
 * Landing corporativa bajo el sistema "Transatlantic Executive Ledger":
 * papel cálido, verde bosque, serif editorial, índices monoespaciados y
 * fidelidad literal a CONTEXT.md (incluye JSON-LD Organization).
 */

import Link from "next/link";
import { Badge, buttonStyles, SectionKicker } from "./_components/ui";

const SERVICIOS = [
  {
    n: "01",
    titulo: "Headhunting Ejecutivo",
    texto:
      "Búsqueda y selección de perfiles ejecutivos y mandos medios. Proceso personalizado con garantía de reemplazo.",
    etiqueta: "Tarifa 22 % · Con garantía",
    detalle: "Búsqueda directa · Evaluación por competencias",
  },
  {
    n: "02",
    titulo: "Outsourcing de Atención al Cliente",
    texto:
      "Equipos especializados para empresas tecnológicas. Formación continua y supervisión dedicada.",
    etiqueta: "Operación bilingüe · SLA activo",
    detalle: "Cobertura ES / EN · Equipos supervisados",
  },
  {
    n: "03",
    titulo: "Formación Corporativa",
    texto:
      "Programas de soft skills y liderazgo. Cursos presenciales y en línea adaptados a cada organización.",
    etiqueta: "Presencial y online",
    detalle: "Liderazgo · Soft skills · Certificación",
  },
] as const;

const RAZONES = [
  { n: "01", dato: "12 años", texto: "de experiencia en el mercado latinoamericano" },
  { n: "02", dato: "España / EE. UU.", texto: "presencia regional en Valencia y Miami" },
  { n: "03", dato: "+500", texto: "procesos exitosos de selección completados" },
  { n: "04", dato: "Sectorial", texto: "tecnología, retail y servicios financieros" },
] as const;

export default function HomePage() {
  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "Nexova",
            description: "Consultora de recursos humanos y adquisición de talento",
            url: "https://nexova.com",
            foundingDate: "2011",
            address: [
              {
                "@type": "PostalAddress",
                addressCountry: "ES",
                addressLocality: "Valencia",
                addressRegion: "Comunidad Valenciana",
              },
              {
                "@type": "PostalAddress",
                addressCountry: "US",
                addressLocality: "Miami",
                addressRegion: "Florida",
              },
            ],
            contactPoint: {
              "@type": "ContactPoint",
              telephone: "+34-960-123-456",
              contactType: "customer service",
              availableLanguage: ["Spanish", "English"],
            },
            sameAs: [
              "https://linkedin.com/company/nexova",
              "https://instagram.com/nexova",
            ],
          }),
        }}
      />

      {/* Pantalla 1: Hero */}
      <section
        id="inicio"
        aria-labelledby="inicio-heading"
        className="flex min-h-[calc(100svh-4rem)] items-center border-b border-line py-12 sm:py-16 lg:py-20"
      >
        <div
          data-enter
          className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.12fr_0.88fr] lg:gap-16 lg:px-8"
        >
          <div className="space-y-6">
            <SectionKicker index="EST. 2011">
              Consultora de RRHH · Valencia — Miami
            </SectionKicker>

            <h1
              id="inicio-heading"
              className="font-display text-3xl font-bold leading-[1.12] tracking-tight text-ink sm:text-5xl lg:text-[3.2rem]"
            >
              Construimos equipos excepcionales para empresas en crecimiento
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Consultora de recursos humanos y adquisición de talento con más de 10 años ayudando a
              empresas de tecnología, retail y servicios financieros a encontrar y desarrollar el
              mejor talento.
            </p>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <Link
                href="/talento"
                className={buttonStyles("primary", "md", "min-h-12 px-6 py-3 font-semibold")}
              >
                Únete a nuestro banco de talento
              </Link>
              <a
                href="#servicios"
                className={buttonStyles("secondary", "md", "min-h-12 px-6 py-3 font-semibold")}
              >
                Ver servicios
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              <span>Valencia · EUR</span>
              <span aria-hidden="true" className="text-line">
                /
              </span>
              <span>Miami · USD</span>
              <span aria-hidden="true" className="text-line">
                /
              </span>
              <span>ES · EN</span>
            </div>
          </div>

          {/* Ficha editorial de evaluación de candidato (sin datos personales) */}
          <aside
            aria-label="Expediente editorial de evaluación de candidato"
            className="card-lift rounded-md border border-line bg-surface p-6 sm:p-8"
          >
            <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
                  Expediente de cribado
                </p>
                <p className="mt-1 font-display text-base font-bold text-ink">
                  Evaluación por competencias
                </p>
              </div>
              <Badge tone="accent" mono>
                N.º 9842
              </Badge>
            </div>

            <dl className="divide-y divide-line text-sm">
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                  Perfil
                </dt>
                <dd className="text-right font-semibold text-ink">Tecnológico · Ventas B2B</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                  Operación
                </dt>
                <dd className="text-right font-medium text-ink">Valencia / Miami</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                  Inglés
                </dt>
                <dd className="font-mono font-medium text-ink tabular-nums">C1 Avanzado</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 py-3.5">
                <dt className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
                  SLA respuesta
                </dt>
                <dd className="font-mono font-medium text-ink tabular-nums">&lt; 24 h</dd>
              </div>
            </dl>

            <div className="mt-2 flex items-center justify-between gap-4 rounded-md border border-status-ok-line bg-accent-soft px-4 py-4">
              <div className="space-y-0.5">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-accent">
                  Coincidencia técnica
                </p>
                <p className="text-xs text-muted">Validación completada · sin datos personales</p>
              </div>
              <span className="font-display text-3xl font-bold text-accent tabular-nums">
                98 %
              </span>
            </div>
          </aside>
        </div>
      </section>

      {/* Pantalla 2: Servicios */}
      <section
        id="servicios"
        aria-labelledby="servicios-heading"
        className="flex min-h-[calc(100svh-4rem)] items-center border-b border-line py-16 sm:py-20"
      >
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-12 flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <SectionKicker index="01">Líneas de práctica</SectionKicker>
              <h2
                id="servicios-heading"
                className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl"
              >
                Servicios
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Tres áreas especializadas para acompañar el crecimiento de equipos en España y
              Estados Unidos.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {SERVICIOS.map((s) => (
              <article
                key={s.n}
                className="card-lift flex flex-col justify-between rounded-md border border-line bg-surface p-7 hover:border-accent/60"
              >
                <div>
                  <div className="mb-7 flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tracking-[0.16em] text-accent tabular-nums">
                      {s.n}
                    </span>
                    <Badge tone="accent" mono className="text-[10px]">
                      {s.etiqueta}
                    </Badge>
                  </div>
                  <h3 className="mb-3 font-display text-xl font-bold leading-snug text-ink">
                    {s.titulo}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted">{s.texto}</p>
                </div>

                <div className="mt-8 border-t border-line pt-4">
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted">
                    {s.detalle}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Pantalla 3: Por qué Nexova + CTA banco de talento */}
      <section
        id="por-que-nexova"
        aria-labelledby="talento-heading"
        className="flex min-h-[calc(100svh-4rem)] items-center py-16 sm:py-20"
      >
        <div className="mx-auto w-full max-w-6xl space-y-12 px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <SectionKicker index="02">Trayectoria contrastada</SectionKicker>
              <h2
                id="talento-heading"
                className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl"
              >
                Por qué Nexova
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted">
              Desde 2011 conectamos talento especializado con empresas medianas de tecnología,
              retail y servicios financieros.
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {RAZONES.map((r) => (
              <div key={r.n} className="rounded-md border border-line bg-surface p-6">
                <p className="font-mono text-[10px] font-medium tracking-[0.16em] text-accent tabular-nums">
                  {r.n}
                </p>
                <dt className="mt-3 font-display text-2xl font-bold tracking-tight text-ink tabular-nums">
                  {r.dato}
                </dt>
                <dd className="mt-2 text-sm leading-relaxed text-muted">{r.texto}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-col items-start justify-between gap-8 rounded-md border border-inverse bg-inverse p-8 text-ink-inverse sm:flex-row sm:items-center sm:p-11">
            <div className="space-y-3">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-inverse-muted">
                Banco de talento · Valencia y Miami
              </p>
              <h3 className="font-display text-2xl font-bold tracking-tight">
                ¿Buscas tu próxima oportunidad?
              </h3>
              <p className="max-w-xl text-sm leading-relaxed text-ink-inverse-muted">
                Regístrate en tres pasos y nuestro equipo de selección te contactará cuando surja
                una posición alineada con tu perfil.
              </p>
            </div>
            <Link
              href="/talento"
              className="btn-tactile inline-flex min-h-12 shrink-0 items-center justify-center rounded-md bg-bg px-6 py-3 text-sm font-semibold text-ink hover:bg-bg-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg"
            >
              Únete a nuestro banco de talento
            </Link>
          </div>

          <p className="text-center text-sm text-muted">
            ¿Eres una empresa buscando talento? Escríbenos a{" "}
            <a
              href="mailto:contacto@nexova.com"
              className="font-medium text-accent underline underline-offset-4 hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              contacto@nexova.com
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
