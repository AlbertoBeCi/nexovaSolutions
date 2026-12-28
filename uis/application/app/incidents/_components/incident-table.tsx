/**
 * NEXOVA SOLUTIONS - incidents/_components/incident-table.tsx
 * Tabla de incidencias: título/descripción, categoría, origen, sede, fecha
 * de creación y cambio de estado en línea.
 */

"use client";

import {
  Badge,
  ResponsiveTable,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
} from "@/app/_components/ui";
import {
  INCIDENT_BRANCH_LABELS,
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_ORIGIN_LABELS,
  type Incident,
  type IncidentStatus,
} from "@/types/incident";
import { StatusSelect } from "./status-select";

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function IncidentTable({
  incidents,
  busyId,
  onStatusChange,
}: {
  incidents: Incident[];
  busyId: number | null;
  onStatusChange: (incident: Incident, nextStatus: IncidentStatus) => void;
}) {
  return (
    <ResponsiveTable captionId="incidents-table-caption" caption="Incidencias registradas">
      <thead>
        <tr>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Incidencia</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Categoría</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Origen</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Sede</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Creada (UTC)</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Estado</th>
        </tr>
      </thead>
      <tbody>
        {incidents.map((incident) => {
          const busy = busyId === incident.id;
          return (
            <tr
              key={incident.id}
              className="align-top transition-colors duration-150 hover:bg-bg-alt/40"
            >
              <td data-label="Incidencia" className={TABLE_CELL_CLASS}>
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-ink">
                    <span className="mr-1.5 font-mono text-xs text-muted tabular-nums">
                      #{incident.id}
                    </span>
                    {incident.title}
                  </span>
                  <span className="max-w-96 text-xs text-muted">{incident.description}</span>
                </div>
              </td>
              <td data-label="Categoría" className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                <Badge tone="neutral">{INCIDENT_CATEGORY_LABELS[incident.category]}</Badge>
              </td>
              <td data-label="Origen" className={`${TABLE_CELL_CLASS} whitespace-nowrap text-muted`}>
                {INCIDENT_ORIGIN_LABELS[incident.origin]}
              </td>
              <td data-label="Sede" className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                <Badge tone="accent" mono>
                  {INCIDENT_BRANCH_LABELS[incident.branch]}
                </Badge>
              </td>
              <td
                data-label="Creada (UTC)"
                className={`${TABLE_CELL_CLASS} whitespace-nowrap font-mono text-xs text-muted tabular-nums`}
              >
                {dateFormatter.format(new Date(incident.createdAt))}
              </td>
              <td data-label="Estado" className={TABLE_CELL_CLASS}>
                <StatusSelect
                  incidentId={incident.id}
                  status={incident.status}
                  disabled={busy}
                  onChange={(nextStatus) => onStatusChange(incident, nextStatus)}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </ResponsiveTable>
  );
}
