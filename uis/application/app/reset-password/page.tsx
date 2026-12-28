/**
 * NEXOVA SOLUTIONS - app/reset-password/page.tsx
 * Establece la nueva contraseña (POST /auth/reset-password) a partir del
 * token que llega por query string (?token=...), tal como lo logueo
 * POST /auth/forgot-password. Exito -> redirige a /login?reset=success.
 */
"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { resetPassword } from "@/lib/auth-api";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS } from "@/app/_components/form-styles";
import { Card, SectionKicker } from "@/app/_components/ui";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token] = useState<string | null>(() => searchParams.get("token"));

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("token=")) {
      window.history.replaceState(null, "", "/reset-password");
    }
  }, []);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setErrorMessage("Las contraseñas no coinciden.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await resetPassword(token ?? "", newPassword);
      router.replace("/login?reset=success");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo restablecer la contraseña.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <main className="mx-auto flex min-h-[75vh] w-full max-w-md flex-col justify-center px-4 py-10">
        <Card padding="lg" className="flex flex-col gap-5">
          <header className="flex flex-col gap-2 border-b border-line pb-4">
            <SectionKicker>Seguridad de cuenta</SectionKicker>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
              Enlace inválido
            </h1>
          </header>
          <p role="alert" className={ERROR_CLASS}>
            Este enlace no incluye un token de restablecimiento. Pide uno nuevo desde{" "}
            <Link href="/forgot-password" className="font-medium underline underline-offset-4">
              ¿Olvidaste tu contraseña?
            </Link>
            .
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[75vh] w-full max-w-md flex-col justify-center px-4 py-10">
      <Card padding="lg" className="flex flex-col gap-6">
        <header className="flex flex-col gap-2 border-b border-line pb-4">
          <SectionKicker>Seguridad de cuenta</SectionKicker>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Restablecer contraseña
          </h1>
          <p className="text-sm text-muted">
            Elige una contraseña nueva de al menos 8 caracteres, con mayúscula, minúscula y número.
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <label className={LABEL_CLASS}>
            Nueva contraseña
            <input
              type="password"
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          <label className={LABEL_CLASS}>
            Confirmar contraseña
            <input
              type="password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          {errorMessage && (
            <p role="alert" className={ERROR_CLASS}>
              {errorMessage}
            </p>
          )}

          <button type="submit" disabled={submitting} className={PRIMARY_BUTTON_CLASS}>
            {submitting ? "Guardando…" : "Restablecer contraseña"}
          </button>
        </form>
      </Card>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  );
}
