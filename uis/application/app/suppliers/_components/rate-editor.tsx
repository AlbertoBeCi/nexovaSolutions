/**
 * NEXOVA SOLUTIONS - suppliers/_components/rate-editor.tsx
 * Tarifa mensual de una fila con edición rápida en línea (PATCH /suppliers/{id}/rate).
 * La fila se actualiza con la respuesta de la API cuando `onSave` resuelve.
 */

"use client";

import { useState, type FormEvent } from "react";
import { Badge, Button, FIELD_BASE_CLASS } from "@/app/_components/ui";
import { formatMonthlyRate, type Supplier } from "@/types/supplier";

export function RateEditor({
  supplier,
  disabled,
  onSave,
}: {
  supplier: Supplier;
  disabled: boolean;
  onSave: (monthlyRate: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    setDraft(String(supplier.monthlyRate));
    setError(null);
    setEditing(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rate = Number(draft.replace(",", "."));
    if (!Number.isFinite(rate) || rate <= 0) {
      setError("La tarifa debe ser mayor que 0.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(rate);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la tarifa.");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex flex-col items-start gap-1">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-sm font-medium whitespace-nowrap text-ink tabular-nums">
            {formatMonthlyRate(supplier.monthlyRate, supplier.currency)}
          </span>
          <Badge tone="neutral" mono>
            {supplier.currency}
          </Badge>
        </div>
        <button
          type="button"
          onClick={startEditing}
          disabled={disabled}
          className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-55"
        >
          Editar tarifa
        </button>
      </div>
    );
  }

  const errorId = `rate-error-${supplier.id}`;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-w-44 flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={`Nueva tarifa mensual de ${supplier.name} en ${supplier.currency}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`${FIELD_BASE_CLASS} w-28 px-2 py-1 font-mono tabular-nums`}
        />
        <Badge tone="neutral" mono>
          {supplier.currency}
        </Badge>
      </div>
      <div className="flex gap-1.5">
        <Button type="submit" variant="primary" size="sm" disabled={saving}>
          {saving ? "Guardando..." : "Guardar"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setEditing(false)}
          disabled={saving}
        >
          Cancelar
        </Button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs text-status-err-ink">
          {error}
        </p>
      )}
    </form>
  );
}
