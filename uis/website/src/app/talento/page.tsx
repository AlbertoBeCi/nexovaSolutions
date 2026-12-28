/**
 * NEXOVA SOLUTIONS - website/talento/page.tsx
 * Registro de talento editorial en dos columnas, aviso B2B literal de CONTEXT.md
 * y formulario de 3 pasos (<TalentForm/>).
 */

import type { Metadata } from "next";
import { Card, SectionKicker } from "../_components/ui";
import { TalentForm } from "../_components/talent-form";

export const metadata: Metadata = {
  title: "Registro de Talento",
  description:
    "Regístrate en la bolsa de talento de Nexova Solutions. Comparte tu perfil profesional y te contactaremos cuando encaje con una oportunidad en tecnología, retail o servicios financieros en Valencia y Miami.",
};

export default function TalentoPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
        <div className="space-y-6">
          <div className="space-y-3">
            <SectionKicker index="03">Banco de talento · Solo candidatos</SectionKicker>
            <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
              Registro de Talento
            </h1>
            <p className="text-base leading-relaxed text-muted">
              Completa tus datos profesionales en 3 pasos. Evaluaremos tu perfil y te contactaremos
              cuando surja una oportunidad que encaje contigo.
            </p>
          </div>

          <Card padding="md" className="space-y-4">
            <h2 className="font-display text-base font-bold text-ink">
              ¿Cómo evaluamos tu candidatura?
            </h2>
            <ul className="space-y-3 text-sm text-muted">
              <li className="flex items-start gap-3">
                <span className="font-mono text-xs font-semibold text-accent tabular-nums">
                  01
                </span>
                <span>
                  Revisión de experiencia, sector e idiomas por nuestro equipo en Valencia y Miami.
                </span>
              </li>
              <li className="flex items-start gap-3 border-t border-line pt-3">
                <span className="font-mono text-xs font-semibold text-accent tabular-nums">
                  02
                </span>
                <span>
                  Contacto directo cuando exista una vacante alineada con tu disponibilidad.
                </span>
              </li>
              <li className="flex items-start gap-3 border-t border-line pt-3">
                <span className="font-mono text-xs font-semibold text-accent tabular-nums">
                  03
                </span>
                <span>
                  Tratamiento confidencial conforme a nuestra política de datos de selección.
                </span>
              </li>
            </ul>
          </Card>

          <Card subtle padding="md" className="space-y-1.5 text-sm text-muted">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
              Empresas y clientes B2B
            </p>
            <p className="m-0 leading-relaxed text-ink">
              ¿Eres una empresa buscando talento? Escríbenos a{" "}
              <a
                href="mailto:contacto@nexova.com"
                className="font-semibold text-accent underline underline-offset-4 hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                contacto@nexova.com
              </a>
            </p>
          </Card>
        </div>

        <div>
          <TalentForm />
        </div>
      </div>
    </main>
  );
}
