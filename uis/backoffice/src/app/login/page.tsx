/**
 * NEXOVA SOLUTIONS - app/login/page.tsx
 * Inicio de sesión editorial en Backoffice (POST /auth/login).
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS } from "../_components/form-styles";
import { Card, SectionKicker } from "../_components/ui";
import { login } from "../../lib/auth-api";
import { getSafeReturnTo } from "../../lib/auth-navigation";

const APPLICATION_URL = process.env.NEXT_PUBLIC_APPLICATION_URL ?? "http://localhost:3001";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await login({ email: email.trim(), password });
      const requestedReturnTo = new URLSearchParams(window.location.search).get("next");
      router.replace(getSafeReturnTo(requestedReturnTo) ?? "/");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-md flex-col justify-center gap-6 px-4 py-10 sm:px-6">
      <Card padding="lg" className="space-y-6">
        <header className="space-y-2 border-b border-line pb-4">
          <SectionKicker>Nexova · Backoffice</SectionKicker>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Iniciar sesión
          </h1>
          <p className="text-sm text-muted">
            Accede con tu cuenta interna para gestionar talento, inventario, telemetría y reportes.
          </p>
        </header>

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

          <label className={LABEL_CLASS}>
            Contraseña
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          {errorMessage ? (
            <p role="alert" className={ERROR_CLASS}>
              {errorMessage}
            </p>
          ) : null}

          <button type="submit" disabled={submitting} className={PRIMARY_BUTTON_CLASS}>
            {submitting ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <div className="flex flex-col items-center gap-2 border-t border-line pt-4 text-sm font-medium">
          <a
            href={`${APPLICATION_URL}/forgot-password`}
            className="text-muted underline-offset-4 transition-colors hover:text-accent hover:underline"
          >
            ¿Olvidaste tu contraseña?
          </a>
          <Link
            href="/register"
            className="text-accent underline-offset-4 transition-colors hover:text-accent-strong hover:underline"
          >
            ¿No tienes cuenta? Crear una
          </Link>
        </div>
      </Card>
    </main>
  );
}
