/**
 * NEXOVA SOLUTIONS - app/account/profile/page.tsx
 * Perfil de cuenta interna en Backoffice.
 */
"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS, PRIMARY_BUTTON_CLASS, SUCCESS_CLASS } from "../../_components/form-styles";
import { Badge, Card, SectionKicker } from "../../_components/ui";
import { RequireAuth } from "../../_components/require-auth";
import { updateMyProfile } from "../../../lib/auth-api";
import { USER_ROLES, type User } from "../../../types/auth";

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
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Card padding="lg" className="space-y-6">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div className="space-y-1">
            <SectionKicker>Sesión interna</SectionKicker>
            <h1 className="font-display text-2xl font-bold text-ink">Mi cuenta</h1>
            <p className="font-mono text-xs text-muted">{currentUser.email}</p>
          </div>
          <Badge tone="accent" mono>
            {ROLE_LABELS[currentUser.role]}
          </Badge>
        </header>

        <section aria-labelledby="profile-form-title" className="flex flex-col gap-4">
          <h2 id="profile-form-title" className="font-display text-base font-bold text-ink">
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
                className={`${FIELD_CLASS} font-mono tabular-nums`}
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

            {errorMessage ? (
              <p role="alert" className={ERROR_CLASS}>
                {errorMessage}
              </p>
            ) : null}
            {successMessage ? <p className={SUCCESS_CLASS}>{successMessage}</p> : null}

            <button type="submit" disabled={submitting} className={`${PRIMARY_BUTTON_CLASS} w-fit`}>
              {submitting ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        </section>

        <div className="border-t border-line pt-4">
          <Link
            href="/account/change-password"
            className="text-sm font-medium text-accent underline-offset-4 hover:text-accent-strong hover:underline"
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
