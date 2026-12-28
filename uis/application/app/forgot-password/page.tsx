/**
 * NEXOVA SOLUTIONS - app/forgot-password/page.tsx
 * Solicita el reset de password (POST /auth/forgot-password). Siempre
 * muestra el mismo mensaje de exito, exista o no el email (lo hace tambien
 * la API, para no revelar que cuentas estan registradas).
 */
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { forgotPassword } from "@/lib/auth-api";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS, SUCCESS_CLASS } from "@/app/_components/form-styles";
import { Card, SectionKicker } from "@/app/_components/ui";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo procesar la solicitud.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-md flex-col justify-center px-4 py-10">
      <Card padding="lg" className="flex flex-col gap-6">
        <header className="flex flex-col gap-2 border-b border-line pb-4">
          <SectionKicker>Seguridad de cuenta</SectionKicker>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            ¿Olvidaste tu contraseña?
          </h1>
          <p className="text-sm text-muted">
            Escribe tu email y, si está registrado, te enviamos instrucciones para restablecerla.
          </p>
        </header>

        {sent ? (
          <p role="status" className={SUCCESS_CLASS}>
            Si el email está registrado, enviamos instrucciones para restablecer la contraseña.
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <label className={LABEL_CLASS}>
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={FIELD_CLASS}
              />
            </label>

            {errorMessage && (
              <p role="alert" className={ERROR_CLASS}>
                {errorMessage}
              </p>
            )}

            <button type="submit" disabled={submitting} className={PRIMARY_BUTTON_CLASS}>
              {submitting ? "Enviando…" : "Enviar instrucciones"}
            </button>
          </form>
        )}

        <div className="border-t border-line pt-4 text-center text-sm font-medium">
          <Link
            href="/login"
            className="text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Volver a iniciar sesión
          </Link>
        </div>
      </Card>
    </main>
  );
}
