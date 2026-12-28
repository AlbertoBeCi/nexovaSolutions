/**
 * NEXOVA SOLUTIONS - app/account/profile/page.tsx
 * Vista principal de "Mi cuenta": email/role (de GET /auth/me, vía
 * RequireAuth) + formulario de perfil (PUT /profiles/me, upsert). Requiere
 * sesión activa.
 */
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS, SUCCESS_CLASS } from "@/app/_components/form-styles";
import { RequireAuth } from "@/app/_components/require-auth";
import { Badge, Card, SectionKicker } from "@/app/_components/ui";
import { updateMyProfile } from "@/lib/auth-api";
import { USER_ROLES, type User } from "@/types/auth";

const ROLE_LABELS: Record<(typeof USER_ROLES)[number], string> = {
  admin: "Administrador",
  manager: "Responsable",
  user: "Operador",
};

interface FormState {
  name: string;
  phone: string;
  address: string;
}

function toFormState(user: User): FormState {
  return {
    name: user.profile?.name ?? "",
    phone: user.profile?.phone ?? "",
    address: user.profile?.address ?? "",
  };
}

function ProfileView({ currentUser }: { currentUser: User }) {
  const [form, setForm] = useState<FormState>(() => toFormState(currentUser));
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim()) {
      setErrorMessage("El nombre es obligatorio.");
      setSuccessMessage(null);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await updateMyProfile({
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
      });
      setSuccessMessage("Perfil actualizado correctamente.");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo actualizar el perfil.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8 sm:px-6">
      <Card padding="lg" className="flex flex-col gap-6">
        <header className="flex flex-col gap-2 border-b border-line pb-4">
          <SectionKicker>Sesión interna</SectionKicker>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">Mi cuenta</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="font-mono text-xs">{currentUser.email}</span>
            <Badge tone="accent" mono>
              {ROLE_LABELS[currentUser.role]}
            </Badge>
          </div>
        </header>

        <section aria-labelledby="profile-form-title" className="flex flex-col gap-4">
          <h2 id="profile-form-title" className="font-display text-lg font-bold text-ink">
            Datos de perfil
          </h2>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <label className={LABEL_CLASS}>
              Nombre
              <input
                type="text"
                autoComplete="name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                className={FIELD_CLASS}
              />
            </label>

            <label className={LABEL_CLASS}>
              Teléfono
              <input
                type="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                className={FIELD_CLASS}
              />
            </label>

            <label className={LABEL_CLASS}>
              Dirección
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
            {successMessage && (
              <p role="status" className={SUCCESS_CLASS}>
                {successMessage}
              </p>
            )}

            <button type="submit" disabled={submitting} className={PRIMARY_BUTTON_CLASS}>
              {submitting ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        </section>

        <div className="border-t border-line pt-4">
          <Link
            href="/account/change-password"
            className="text-sm font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Cambiar contraseña →
          </Link>
        </div>
      </Card>
    </main>
  );
}

export default function ProfilePage() {
  return <RequireAuth>{(currentUser) => <ProfileView currentUser={currentUser} />}</RequireAuth>;
}
