"use client";

import { useEffect, useState } from "react";

import type { TelemetryReport } from "../../../../../packages/shared/types/telemetry-report";
import { getTelemetryReport } from "../../services/telemetry-report";
import {
  Badge,
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  ResponsiveTable,
  SectionKicker,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
  TABLE_NUM_CELL_CLASS,
  TableSkeleton,
} from "../_components/ui";

const EVENT_TYPE_LABELS: Record<string, string> = {
  page_viewed: "Página visitada",
  client_request_completed: "Petición completada",
  page_performance_recorded: "Rendimiento de página registrado",
  flow_started: "Flujo iniciado",
  flow_submitted: "Flujo enviado",
  flow_completed: "Flujo completado",
  inbound_order_created: "Entrada de inventario registrada",
  outbound_order_created: "Salida de inventario registrada",
  login_failed: "Inicio de sesión fallido",
  login_succeeded: "Inicio de sesión correcto",
};

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const numberFormatter = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const percentFormatter = new Intl.NumberFormat("es-ES", {
  style: "percent",
  maximumFractionDigits: 1,
});

function formatPeriod(value: string): string {
  return `${dateFormatter.format(new Date(value))} UTC`;
}

function MetricSection<T extends object>({
  index,
  captionId,
  title,
  description,
  rows,
  emptyMessage,
  rowKey,
  columns,
}: {
  index: string;
  captionId: string;
  title: string;
  description: string;
  rows: T[];
  emptyMessage: string;
  rowKey: (row: T) => string;
  columns: Array<{ label: string; render: (row: T) => React.ReactNode; align?: "left" | "right" }>;
}) {
  return (
    <Card padding="md" className="space-y-4">
      <header className="space-y-1 border-b border-line pb-3">
        <SectionKicker index={index}>Métrica operativa</SectionKicker>
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        <p className="text-sm text-muted">{description}</p>
      </header>
      {rows.length === 0 ? (
        <EmptyState kicker="Sin actividad" title={emptyMessage} description="Los registros aparecerán cuando haya tráfico en la ventana UTC consultada." />
      ) : (
        <ResponsiveTable captionId={captionId} caption={title}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.label}
                  scope="col"
                  className={`${TABLE_HEAD_CELL_CLASS} ${column.align === "right" ? "text-right" : ""}`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="transition-colors duration-150 hover:bg-bg-alt/40">
                {columns.map((column, colIdx) =>
                  colIdx === 0 ? (
                    <th
                      key={column.label}
                      scope="row"
                      className={`${TABLE_CELL_CLASS} whitespace-nowrap font-mono text-xs text-ink tabular-nums`}
                    >
                      {column.render(row)}
                    </th>
                  ) : (
                    <td
                      key={column.label}
                      data-label={column.label}
                      className={
                        column.align === "right" ? TABLE_NUM_CELL_CLASS : `${TABLE_CELL_CLASS} text-muted`
                      }
                    >
                      {column.render(row)}
                    </td>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      )}
    </Card>
  );
}

export function TelemetryDashboard() {
  const [report, setReport] = useState<TelemetryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getTelemetryReport()
      .then((result) => {
        if (active) setReport(result);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "No se pudo cargar el reporte técnico.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  function refreshReport() {
    setError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <SectionKicker index="06">Analítica · Observabilidad UTC · Sin PII</SectionKicker>
          <p className="text-sm text-muted">
            Volumen de eventos, errores de peticiones, latencia observada y accesos del sistema.
          </p>
          {report ? (
            <p className="pt-1 font-mono text-xs text-muted tabular-nums">
              Período UTC:{" "}
              <time dateTime={report.period.from}>{formatPeriod(report.period.from)}</time>
              {" — "}
              <time dateTime={report.period.to}>{formatPeriod(report.period.to)}</time>
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="info" mono>
            Sin datos personales
          </Badge>
          <button
            type="button"
            onClick={refreshReport}
            disabled={loading}
            className={buttonStyles("primary", "sm", "disabled:cursor-wait")}
          >
            {loading ? "Actualizando…" : "Actualizar reporte"}
          </button>
        </div>
      </header>

      {loading ? (
        <div className="space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent">
            Cargando métricas técnicas…
          </p>
          <TableSkeleton rows={4} columns={4} label="Cargando métricas técnicas…" />
        </div>
      ) : null}

      {error ? (
        <ErrorState
          title="No se pudo cargar la telemetría"
          message={error}
          onRetry={refreshReport}
        />
      ) : null}

      {report ? (
        <div className="flex flex-col gap-5">
          <MetricSection
            index="01"
            captionId="telemetry-volume-caption"
            title="Volumen de eventos"
            description="Eventos registrados por día y tipo."
            rows={report.metrics.events_per_day}
            emptyMessage="No hay eventos en este período."
            rowKey={(row) => `${row.date}-${row.event_type}`}
            columns={[
              { label: "Día UTC", render: (row) => row.date },
              {
                label: "Tipo de evento",
                render: (row) => EVENT_TYPE_LABELS[row.event_type] ?? "Otro evento técnico",
              },
              { label: "Eventos", align: "right", render: (row) => numberFormatter.format(row.events) },
            ]}
          />

          <MetricSection
            index="02"
            captionId="telemetry-errors-caption"
            title="Errores de peticiones"
            description="Errores HTTP y fallos de red observados por el cliente, agrupados por ruta."
            rows={report.metrics.request_error_rate}
            emptyMessage="No hay peticiones para calcular la tasa de errores."
            rowKey={(row) => `${row.date}-${row.route_template}`}
            columns={[
              { label: "Día UTC", render: (row) => row.date },
              {
                label: "Ruta",
                render: (row) => (
                  <code className="rounded-sm bg-bg-alt px-1.5 py-0.5 font-mono text-xs text-ink">
                    {row.route_template}
                  </code>
                ),
              },
              { label: "Peticiones", align: "right", render: (row) => numberFormatter.format(row.requests) },
              { label: "Errores", align: "right", render: (row) => numberFormatter.format(row.errors) },
              { label: "Tasa", align: "right", render: (row) => percentFormatter.format(row.error_rate) },
            ]}
          />

          <MetricSection
            index="03"
            captionId="telemetry-latency-caption"
            title="Latencia observada"
            description="Media y percentil 95 de la duración de peticiones, en milisegundos."
            rows={report.metrics.latency_by_route}
            emptyMessage="No hay datos de duración válidos para este período."
            rowKey={(row) => `${row.date}-${row.route_template}`}
            columns={[
              { label: "Día UTC", render: (row) => row.date },
              {
                label: "Ruta",
                render: (row) => (
                  <code className="rounded-sm bg-bg-alt px-1.5 py-0.5 font-mono text-xs text-ink">
                    {row.route_template}
                  </code>
                ),
              },
              { label: "Muestras", align: "right", render: (row) => numberFormatter.format(row.samples) },
              { label: "Media (ms)", align: "right", render: (row) => numberFormatter.format(row.mean_ms) },
              { label: "P95 (ms)", align: "right", render: (row) => numberFormatter.format(row.p95_ms) },
            ]}
          />

          <MetricSection
            index="04"
            captionId="telemetry-auth-caption"
            title="Fallos de inicio de sesión"
            description="Fallos sobre el total de intentos por día."
            rows={report.metrics.auth_failure_rate}
            emptyMessage="No hay intentos de inicio de sesión registrados en este período."
            rowKey={(row) => row.date}
            columns={[
              { label: "Día UTC", render: (row) => row.date },
              { label: "Intentos", align: "right", render: (row) => numberFormatter.format(row.attempts) },
              { label: "Fallos", align: "right", render: (row) => numberFormatter.format(row.failures) },
              {
                label: "Tasa de fallos",
                align: "right",
                render: (row) => percentFormatter.format(row.failure_rate),
              },
            ]}
          />
        </div>
      ) : null}
    </main>
  );
}
