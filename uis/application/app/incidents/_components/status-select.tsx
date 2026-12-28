/**
 * NEXOVA SOLUTIONS - incidents/_components/status-select.tsx
 * Cambio de estado en línea. Solo ofrece las transiciones válidas desde el
 * estado actual (nextStatusOptions, ver types/incident.ts); los estados
 * finales (resuelta/descartada) se muestran como insignia bloqueada, sin
 * selector.
 */

"use client";

import { Badge, FIELD_BASE_CLASS } from "@/app/_components/ui";
import {
  INCIDENT_STATUS_LABELS,
  isFinalStatus,
  isIncidentStatus,
  nextStatusOptions,
  type IncidentStatus,
} from "@/types/incident";

const STATUS_TONE: Record<IncidentStatus, "info" | "warning" | "success" | "neutral"> = {
  open: "info",
  in_progress: "warning",
  resolved: "success",
  discarded: "neutral",
};

export function StatusSelect({
  incidentId,
  status,
  disabled,
  onChange,
}: {
  incidentId: number;
  status: IncidentStatus;
  disabled: boolean;
  onChange: (nextStatus: IncidentStatus) => void;
}) {
  if (isFinalStatus(status)) {
    return (
      <span title="Estado final: no admite más cambios" className="inline-flex">
        <Badge tone={STATUS_TONE[status]}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {INCIDENT_STATUS_LABELS[status]}
        </Badge>
      </span>
    );
  }

  const nextOptions = nextStatusOptions(status);

  return (
    <select
      aria-label={`Cambiar el estado de la incidencia #${incidentId} (actualmente ${INCIDENT_STATUS_LABELS[status]})`}
      value={status}
      disabled={disabled}
      onChange={(event) => {
        const value = event.target.value;
        if (isIncidentStatus(value) && value !== status) onChange(value);
      }}
      className={`${FIELD_BASE_CLASS} w-auto min-w-32 px-2.5 py-1 text-xs`}
    >
      <option value={status}>{INCIDENT_STATUS_LABELS[status]}</option>
      {nextOptions.map((option) => (
        <option key={option} value={option}>
          {INCIDENT_STATUS_LABELS[option]}
        </option>
      ))}
    </select>
  );
}
