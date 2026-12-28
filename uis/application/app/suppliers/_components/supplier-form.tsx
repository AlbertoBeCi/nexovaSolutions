/**
 * NEXOVA SOLUTIONS - suppliers/_components/supplier-form.tsx
 * Alta de proveedor (POST /suppliers). Valida en cliente lo imprescindible
 * (nombre, categorías, tarifa > 0); el resto lo valida la API y su mensaje
 * se muestra tal cual (ya traducido por lib/suppliers-api.ts).
 */

"use client";

import { useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  FIELD_BASE_CLASS,
  LABEL_BASE_CLASS,
  SectionKicker,
} from "@/app/_components/ui";
import { createSupplier } from "@/lib/suppliers-api";
import {
  CATEGORY_LABELS,
  COUNTRY_CURRENCY,
  COUNTRY_LABELS,
  STATUS_LABELS,
  SUPPLIER_CATEGORIES,
  SUPPLIER_COUNTRIES,
  SUPPLIER_STATUSES,
  isSupplierCountry,
  type Supplier,
  type SupplierCategory,
  type SupplierCountry,
  type SupplierStatus,
} from "@/types/supplier";

interface FormState {
  name: string;
  country: SupplierCountry;
  categories: SupplierCategory[];
  monthlyRate: string;
  status: SupplierStatus;
  contractRenewalDate: string;
  contactEmail: string;
  notes: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  country: SUPPLIER_COUNTRIES[0],
  categories: [],
  monthlyRate: "",
  status: SUPPLIER_STATUSES[0],
  contractRenewalDate: "",
  contactEmail: "",
  notes: "",
};

function validate(form: FormState): string | null {
  if (!form.name.trim()) return "El nombre es obligatorio.";
  if (form.categories.length === 0) return "Selecciona al menos una categoría.";
  const rate = Number(form.monthlyRate.replace(",", "."));
  if (!form.monthlyRate.trim() || !Number.isFinite(rate) || rate <= 0) {
    return "La tarifa mensual debe ser mayor que 0.";
  }
  return null;
}

/** Cadena vacía → null, para que la API reciba los opcionales como ausentes. */
function optional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function SupplierForm({
  onCreated,
  onCancel,
}: {
  onCreated: (supplier: Supplier) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const currency = COUNTRY_CURRENCY[form.country];

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleCategory(category: SupplierCategory) {
    setForm((current) => ({
      ...current,
      categories: current.categories.includes(category)
        ? current.categories.filter((c) => c !== category)
        : [...current.categories, category],
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validate(form);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await createSupplier({
        name: form.name.trim(),
        country: form.country,
        categories: form.categories,
        monthlyRate: Number(form.monthlyRate.replace(",", ".")),
        currency,
        status: form.status,
        contractRenewalDate: optional(form.contractRenewalDate),
        contactEmail: optional(form.contactEmail),
        notes: optional(form.notes),
      });
      setForm(EMPTY_FORM);
      onCreated(created);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "No se pudo registrar el proveedor.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card padding="lg">
      <section aria-labelledby="supplier-form-title" className="space-y-5">
        <div className="space-y-1.5 border-b border-line pb-4">
          <SectionKicker index="Alta">Proveedores · Nuevo contrato</SectionKicker>
          <h2 id="supplier-form-title" className="font-display text-xl font-bold text-ink">
            Registrar proveedor
          </h2>
        </div>

        <form onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
          <label className={`${LABEL_BASE_CLASS} sm:col-span-2`}>
            Nombre *
            <input
              type="text"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              autoComplete="organization"
              className={FIELD_BASE_CLASS}
            />
          </label>

          <label className={LABEL_BASE_CLASS}>
            País *
            <select
              value={form.country}
              onChange={(event) => {
                const value = event.target.value;
                if (isSupplierCountry(value)) update("country", value);
              }}
              className={FIELD_BASE_CLASS}
            >
              {SUPPLIER_COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {COUNTRY_LABELS[country]}
                </option>
              ))}
            </select>
          </label>

          <label className={LABEL_BASE_CLASS}>
            <span className="flex items-center justify-between gap-2">
              <span>Tarifa mensual *</span>
              <Badge tone="neutral" mono>
                {currency}
              </Badge>
            </span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={form.monthlyRate}
              onChange={(event) => update("monthlyRate", event.target.value)}
              className={`${FIELD_BASE_CLASS} font-mono tabular-nums`}
            />
            <span className="font-sans text-xs font-normal tracking-normal text-muted normal-case">
              La moneda se fija según el país del contrato (sin conversiones).
            </span>
          </label>

          <fieldset className="flex flex-col gap-2 sm:col-span-2">
            <legend className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-muted">
              Categorías *
            </legend>
            <div className="flex flex-wrap gap-2">
              {SUPPLIER_CATEGORIES.map((category) => {
                const checked = form.categories.includes(category);
                return (
                  <label
                    key={category}
                    className={`relative flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
                      checked
                        ? "border-accent bg-accent font-medium text-accent-ink"
                        : "border-line bg-bg text-ink hover:border-accent hover:bg-accent-soft"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCategory(category)}
                      className="sr-only"
                    />
                    {CATEGORY_LABELS[category]}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label className={LABEL_BASE_CLASS}>
            Estado
            <select
              value={form.status}
              onChange={(event) => update("status", event.target.value as SupplierStatus)}
              className={FIELD_BASE_CLASS}
            >
              {SUPPLIER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>

          <label className={LABEL_BASE_CLASS}>
            Fecha de renovación
            <input
              type="date"
              value={form.contractRenewalDate}
              onChange={(event) => update("contractRenewalDate", event.target.value)}
              className={`${FIELD_BASE_CLASS} font-mono tabular-nums`}
            />
          </label>

          <label className={`${LABEL_BASE_CLASS} sm:col-span-2`}>
            Email de contacto
            <input
              type="email"
              value={form.contactEmail}
              onChange={(event) => update("contactEmail", event.target.value)}
              autoComplete="off"
              className={FIELD_BASE_CLASS}
            />
          </label>

          <label className={`${LABEL_BASE_CLASS} sm:col-span-2`}>
            Notas internas
            <textarea
              rows={2}
              value={form.notes}
              onChange={(event) => update("notes", event.target.value)}
              className={FIELD_BASE_CLASS}
            />
          </label>

          {errorMessage && (
            <div className="sm:col-span-2">
              <ErrorState title="Revisa los datos del proveedor" message={errorMessage} />
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 border-t border-line pt-4 sm:col-span-2">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Registrando…" : "Registrar proveedor"}
            </Button>
            <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
              Cancelar
            </Button>
          </div>
        </form>
      </section>
    </Card>
  );
}
