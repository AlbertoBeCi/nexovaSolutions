/**
 * NEXOVA SOLUTIONS - incidents/_components/incident-filters.tsx
 * Filtros de estado, origen y sede del listado. Controlado: el estado vive
 * en la URL (?status=&origin=&branch=) y lo gestiona IncidentsPanel.
 */

"use client";

import { Card, FIELD_BASE_CLASS, LABEL_BASE_CLASS, buttonStyles } from "@/app/_components/ui";
import {
  INCIDENT_BRANCHES,
  INCIDENT_BRANCH_LABELS,
  INCIDENT_ORIGINS,
  INCIDENT_ORIGIN_LABELS,
  INCIDENT_STATUSES,
  INCIDENT_STATUS_LABELS,
  isIncidentBranch,
  isIncidentOrigin,
  isIncidentStatus,
  type IncidentFilters,
} from "@/types/incident";

export function IncidentFiltersBar({
  filters,
  onChange,
}: {
  filters: IncidentFilters;
  onChange: (filters: IncidentFilters) => void;
}) {
  const hasFilters = filters.status !== null || filters.origin !== null || filters.branch !== null;

  return (
    <Card padding="sm" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <label className={`${LABEL_BASE_CLASS} sm:min-w-44`}>
        Estado
        <select
          value={filters.status ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onChange({ ...filters, status: isIncidentStatus(value) ? value : null });
          }}
          className={FIELD_BASE_CLASS}
        >
          <option value="">Todos los estados</option>
          {INCIDENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {INCIDENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>

      <label className={`${LABEL_BASE_CLASS} sm:min-w-48`}>
        Origen
        <select
          value={filters.origin ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onChange({ ...filters, origin: isIncidentOrigin(value) ? value : null });
          }}
          className={FIELD_BASE_CLASS}
        >
          <option value="">Todos los orígenes</option>
          {INCIDENT_ORIGINS.map((origin) => (
            <option key={origin} value={origin}>
              {INCIDENT_ORIGIN_LABELS[origin]}
            </option>
          ))}
        </select>
      </label>

      <label className={`${LABEL_BASE_CLASS} sm:min-w-44`}>
        Sede
        <select
          value={filters.branch ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onChange({ ...filters, branch: isIncidentBranch(value) ? value : null });
          }}
          className={FIELD_BASE_CLASS}
        >
          <option value="">Todas las sedes</option>
          {INCIDENT_BRANCHES.map((branch) => (
            <option key={branch} value={branch}>
              {INCIDENT_BRANCH_LABELS[branch]}
            </option>
          ))}
        </select>
      </label>

      {hasFilters && (
        <button
          type="button"
          onClick={() => onChange({ status: null, origin: null, branch: null })}
          className={buttonStyles("ghost", "sm", "w-fit self-start sm:self-end")}
        >
          Limpiar filtros
        </button>
      )}
    </Card>
  );
}
