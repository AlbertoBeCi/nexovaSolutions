"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  WeeklyOfficeProgramPerformance,
  WeeklyOfficeProgramPerformanceEntry,
} from "../../../../../packages/shared/types/business-performance";
import {
  getWeeklyOfficeProgramPerformance,
  isIsoMonday,
} from "../../services/business-performance";
import { RequireAuth } from "../_components/require-auth";
import {
  Badge,
  buttonStyles,
  Card,
  EmptyState,
  ErrorState,
  FIELD_BASE_CLASS,
  LABEL_BASE_CLASS,
  ResponsiveTable,
  SectionKicker,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
  TABLE_NUM_CELL_CLASS,
  TableSkeleton,
} from "../_components/ui";

const OFFICE_LABELS = { valencia: "Valencia", miami: "Miami" } as const;
const TITLE = "Reporte Semanal de Desempeño por Oficina y Programa";
const DATE_FORMAT = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "UTC" });
const INTEGER_FORMAT = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });

function formatCurrency(value: number, currency: "EUR" | "USD"): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency,
    currencyDisplay: "code",
  }).format(value);
}

function WeekSelector({ weekStart }: { weekStart: string }) {
  const router = useRouter();
  const [value, setValue] = useState(weekStart);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isIsoMonday(value)) {
          setError("Selecciona el lunes de la semana que quieres consultar.");
          return;
        }
        setError(null);
        router.replace("/reporting?week_start=" + value);
      }}
    >
      <div>
        <label htmlFor="reporting-week" className={`${LABEL_BASE_CLASS} mb-1.5`}>
          Semana (lunes)
        </label>
        <input
          id="reporting-week"
          type="date"
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "reporting-week-error" : undefined}
          className={`${FIELD_BASE_CLASS} font-mono tabular-nums`}
        />
      </div>
      <button type="submit" className={buttonStyles("primary", "md")}>
        Consultar semana
      </button>
      <button
        type="button"
        className={buttonStyles("secondary", "md")}
        onClick={() => router.replace("/reporting")}
      >
        Última semana publicada
      </button>
      {error ? (
        <p id="reporting-week-error" role="alert" className="w-full text-sm font-medium text-status-err-ink">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function CostKpiTable({ entries }: { entries: WeeklyOfficeProgramPerformanceEntry[] }) {
  return (
    <Card padding="md" className="min-w-0 space-y-4">
      <div className="space-y-1 border-b border-line pb-3">
        <SectionKicker index="01">Monedas separadas</SectionKicker>
        <h2 className="font-display text-lg font-bold text-ink">
          Costo de material por oficina/programa
        </h2>
        <p className="text-sm text-muted">
          Importe adquirido durante la semana, en columnas independientes por moneda (sin convertir
          ni sumar EUR y USD).
        </p>
      </div>
      {entries.length === 0 ? (
        <EmptyState
          kicker="Sin datos"
          title="No hay datos publicados para esta semana."
          description="El pipeline semanal aún no ha publicado entradas para la semana seleccionada."
        />
      ) : (
        <ResponsiveTable
          captionId="kpi-cost-caption"
          caption="Costo de material por oficina/programa: desglose en EUR y USD separados"
        >
          <thead>
            <tr>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Oficina
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Programa
              </th>
              <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
                Valencia (EUR)
              </th>
              <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
                Miami (USD)
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr
                key={entry.office + ":" + entry.programme_id}
                className="transition-colors duration-150 hover:bg-bg-alt/40"
              >
                <td data-label="Oficina" className={TABLE_CELL_CLASS}>
                  <Badge tone={entry.office === "valencia" ? "accent" : "info"} mono>
                    {OFFICE_LABELS[entry.office]}
                  </Badge>
                </td>
                <th scope="row" className={`${TABLE_CELL_CLASS} font-mono text-xs font-medium text-ink`}>
                  {entry.programme_id}
                </th>
                <td data-label="Valencia (EUR)" className={TABLE_NUM_CELL_CLASS}>
                  {entry.currency === "EUR" ? formatCurrency(entry.total_material_cost, "EUR") : "—"}
                </td>
                <td data-label="Miami (USD)" className={TABLE_NUM_CELL_CLASS}>
                  {entry.currency === "USD" ? formatCurrency(entry.total_material_cost, "USD") : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      )}
    </Card>
  );
}

function KpiTable({
  index,
  captionId,
  title,
  description,
  entries,
  renderValue,
  valueLabel,
}: {
  index: string;
  captionId: string;
  title: string;
  description: string;
  entries: WeeklyOfficeProgramPerformanceEntry[];
  renderValue: (entry: WeeklyOfficeProgramPerformanceEntry) => string;
  valueLabel: string;
}) {
  return (
    <Card padding="md" className="min-w-0 space-y-4">
      <div className="space-y-1 border-b border-line pb-3">
        <SectionKicker index={index}>KPI semanal</SectionKicker>
        <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
      {entries.length === 0 ? (
        <EmptyState
          kicker="Sin datos"
          title="No hay datos publicados para esta semana."
          description="El pipeline semanal aún no ha publicado entradas para la semana seleccionada."
        />
      ) : (
        <ResponsiveTable
          captionId={captionId}
          caption={`${title}: desglose por oficina y programa`}
        >
          <thead>
            <tr>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Oficina
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Programa
              </th>
              <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
                {valueLabel}
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr
                key={entry.office + ":" + entry.programme_id}
                className="transition-colors duration-150 hover:bg-bg-alt/40"
              >
                <td data-label="Oficina" className={TABLE_CELL_CLASS}>
                  <Badge tone={entry.office === "valencia" ? "accent" : "info"} mono>
                    {OFFICE_LABELS[entry.office]}
                  </Badge>
                </td>
                <th scope="row" className={`${TABLE_CELL_CLASS} font-mono text-xs font-medium text-ink`}>
                  {entry.programme_id}
                </th>
                <td data-label={valueLabel} className={TABLE_NUM_CELL_CLASS}>
                  {renderValue(entry)}
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      )}
    </Card>
  );
}

type ReportResult =
  | { key: string; report: WeeklyOfficeProgramPerformance; error?: never }
  | { key: string; report?: never; error: string };

export function ReportingDashboard({ weekStart }: { weekStart?: string }) {
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<ReportResult | null>(null);
  const validWeek = weekStart === undefined || isIsoMonday(weekStart);
  const requestKey = (weekStart ?? "latest") + ":" + reloadKey;
  const current = result?.key === requestKey ? result : null;
  const loading = validWeek && current === null;
  const report = validWeek ? current?.report : undefined;
  const error = !validWeek
    ? "Selecciona el lunes de la semana que quieres consultar."
    : current?.error;
  const selectorWeek = validWeek ? (weekStart ?? report?.week_start ?? "") : "";

  useEffect(() => {
    if (!validWeek) return;
    let active = true;
    getWeeklyOfficeProgramPerformance(weekStart)
      .then((report) => {
        if (active) setResult({ key: requestKey, report });
      })
      .catch((reason: unknown) => {
        if (active) {
          setResult({
            key: requestKey,
            error:
              reason instanceof Error ? reason.message : "No se pudo cargar el reporte de desempeño.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [weekStart, requestKey, validWeek]);

  const end = report ? new Date(report.week_start + "T00:00:00Z") : null;
  if (end) end.setUTCDate(end.getUTCDate() + 6);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="space-y-2 border-b border-line pb-5">
        <SectionKicker index="07">Solo administración · Desempeño semanal</SectionKicker>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{TITLE}</h1>
        <p className="text-sm text-muted">
          Inversión en material y entregas de formación por oficina y programa.
        </p>
        {report && end ? (
          <p className="pt-1 font-mono text-xs text-muted tabular-nums">
            Período UTC:{" "}
            <time dateTime={report.week_start}>
              {DATE_FORMAT.format(new Date(report.week_start + "T00:00:00Z"))}
            </time>
            {" — "}
            <time dateTime={end.toISOString().slice(0, 10)}>{DATE_FORMAT.format(end)}</time>
          </p>
        ) : null}
      </header>

      <Card padding="sm" className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <WeekSelector key={selectorWeek} weekStart={selectorWeek} />
        <button
          type="button"
          className={buttonStyles("secondary", "md", "w-fit disabled:cursor-wait")}
          disabled={loading || !validWeek}
          onClick={() => setReloadKey((key) => key + 1)}
        >
          Actualizar reporte
        </button>
      </Card>

      {loading ? (
        <div className="space-y-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-accent">
            Cargando reporte de desempeño…
          </p>
          <TableSkeleton rows={4} columns={3} label="Cargando reporte de desempeño…" />
        </div>
      ) : null}

      {error ? (
        <ErrorState
          title="No se pudo consultar el reporte"
          message={error}
          onRetry={validWeek ? () => setReloadKey((key) => key + 1) : undefined}
        />
      ) : null}

      {report ? (
        <>
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-bg-alt/55 px-4 py-2.5 text-xs text-muted">
            <Badge tone="accent" mono>
              Valencia · EUR
            </Badge>
            <Badge tone="info" mono>
              Miami · USD
            </Badge>
            <span>
              Valencia se expresa en EUR y Miami en USD. Los importes de ambas monedas se presentan
              por separado.
            </span>
          </div>

          <div className="grid min-w-0 gap-5 xl:grid-cols-2">
            <CostKpiTable entries={report.entries} />
            <KpiTable
              index="02"
              captionId="kpi-kits-caption"
              title="Kits entregados"
              description="Número de entregas registradas durante la semana."
              entries={report.entries}
              valueLabel="Entregas"
              renderValue={(entry) => INTEGER_FORMAT.format(entry.kits_delivered_count)}
            />
            <KpiTable
              index="03"
              captionId="kpi-shortage-caption"
              title="Frecuencia de escasez"
              description="Veces que el stock cayó por debajo del mínimo configurado durante la semana."
              entries={report.entries}
              valueLabel="Veces"
              renderValue={(entry) => INTEGER_FORMAT.format(entry.shortage_events_count)}
            />
            <KpiTable
              index="04"
              captionId="kpi-variance-caption"
              title="Frecuencia de variación de costo"
              description="Variaciones anómalas del costo del proveedor registradas durante la semana."
              entries={report.entries}
              valueLabel="Veces"
              renderValue={(entry) => INTEGER_FORMAT.format(entry.cost_variance_events_count)}
            />
          </div>
        </>
      ) : null}
    </main>
  );
}

export function ReportingPageContent({ weekStart }: { weekStart?: string }) {
  return (
    <RequireAuth>
      {(currentUser) =>
        currentUser.role === "admin" ? (
          <ReportingDashboard weekStart={weekStart} />
        ) : (
          <main className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
            <SectionKicker index="07">Acceso restringido</SectionKicker>
            <h1 className="font-display text-2xl font-bold text-ink">{TITLE}</h1>
            <p
              role="alert"
              className="rounded-md border border-status-warn-line bg-status-warn-bg p-4 text-sm text-status-warn-ink"
            >
              Este reporte está disponible solo para administradores.
            </p>
          </main>
        )
      }
    </RequireAuth>
  );
}
