/**
 * NEXOVA SOLUTIONS - app/register/page.tsx
 * Registro (POST /users, con Profile opcional embebido si se llena el
 * nombre) + login automatico con las mismas credenciales. Un solo
 * formulario: el backend ya soporta todo en una llamada.
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS } from "@/app/_components/form-styles";
import { Card, SectionKicker } from "@/app/_components/ui";
import { register } from "@/lib/auth-api";

interface FormState {
  email: string;
  password: string;
  confirmPassword: string;
  name: string;
  phone: string;
  address: string;
}

const EMPTY_FORM: FormState = {
  email: "",
  password: "",
  confirmPassword: "",
  name: "",
  phone: "",
  address: "",
};

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.password !== form.confirmPassword) {
      setErrorMessage("Las contraseñas no coinciden.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await register({
        email: form.email.trim(),
        password: form.password,
        name: form.name.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
      });
      router.replace("/");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo completar el registro.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col px-4 py-10">
      <Card padding="lg" className="flex flex-col gap-6">
        <header className="flex flex-col gap-2 border-b border-line pb-4">
          <SectionKicker>Nexova · Operaciones</SectionKicker>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">Crear cuenta</h1>
          <p className="text-sm text-muted">
            Los datos de perfil son opcionales: puedes completarlos ahora o después desde «Mi
            cuenta».
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <label className={LABEL_CLASS}>
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          <label className={LABEL_CLASS}>
            Contraseña
            <input
              type="password"
              required
              autoComplete="new-password"
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
              className={FIELD_CLASS}
            />
            <span className="font-sans text-xs font-normal tracking-normal text-muted normal-case">
              Al menos 8 caracteres.
            </span>
          </label>

          <label className={LABEL_CLASS}>
            Confirmar contraseña
            <input
              type="password"
              required
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(event) => update("confirmPassword", event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          <label className={LABEL_CLASS}>
            Nombre (opcional)
            <input
              type="text"
              autoComplete="name"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          <label className={LABEL_CLASS}>
            Teléfono (opcional)
            <input
              type="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={(event) => update("phone", event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          <label className={LABEL_CLASS}>
            Dirección (opcional)
            <input
              type="text"
              autoComplete="street-address"
              value={form.address}
              onChange={(event) => update("address", event.target.value)}
              className={FIELD_CLASS}
            />
          </label>

          {errorMessage && (
            <p role="alert" className={ERROR_CLASS}>
              {errorMessage}
            </p>
          )}

          <button type="submit" disabled={submitting} className={PRIMARY_BUTTON_CLASS}>
            {submitting ? "Creando cuenta…" : "Crear cuenta"}
          </button>
        </form>

        <div className="border-t border-line pt-4 text-center text-sm font-medium">
          <Link
            href="/login"
            className="text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            ¿Ya tienes cuenta? Iniciar sesión
          </Link>
        </div>
      </Card>
    </main>
  );
}
