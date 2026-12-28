/**
 * NEXOVA SOLUTIONS - incidencias/_components/analysis-summary.tsx
 * Resumen editorial del análisis CSV: métricas, 7 reglas de validación,
 * desglose por categoría/estado e índice de satisfacción.
 */

import type { IncidentsAnalysisSummary } from "../../../types/incidents";
import {
  Card,
  ResponsiveTable,
  SectionKicker,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
  TABLE_NUM_CELL_CLASS,
} from "../../_components/ui";

function MetricCard({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: number;
  tone?: "neutral" | "good" | "bad";
}) {
  const toneClasses =
    tone === "good"
      ? "text-status-ok-ink"
      : tone === "bad"
        ? "text-status-err-ink"
        : "text-ink";

  return (
    <Card padding="md" className="flex flex-col gap-1.5">
      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">
        {label}
      </span>
      <span className={`font-display text-3xl font-bold tabular-nums ${toneClasses}`}>{value}</span>
    </Card>
  );
}

function GroupTable({
  id,
  title,
  groups,
}: {
  id: string;
  title: string;
  groups: IncidentsAnalysisSummary["categories"];
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="font-display text-base font-bold text-ink">{title}</h3>
      <ResponsiveTable captionId={id} caption={title}>
        <thead>
          <tr>
            <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
              Grupo
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
              Cantidad
            </th>
            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
              Porcentaje
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <tr key={group.code} className="transition-colors duration-150 hover:bg-bg-alt/40">
              <th scope="row" className={`${TABLE_CELL_CLASS} font-medium text-ink`}>
                {group.label}
              </th>
              <td data-label="Cantidad" className={TABLE_NUM_CELL_CLASS}>
                {group.count}
              </td>
              <td data-label="Porcentaje" className={TABLE_NUM_CELL_CLASS}>
                {group.percentage.toFixed(1)} %
              </td>
            </tr>
          ))}
        </tbody>
      </ResponsiveTable>
    </div>
  );
}

export function AnalysisSummaryView({ summary }: { summary: IncidentsAnalysisSummary }) {
  const invalidRulesWithIssues = summary.invalidBreakdown.filter((rule) => rule.count > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="space-y-1 border-b border-line pb-4">
        <SectionKicker>Informe de calidad</SectionKicker>
        <h2 className="font-display text-xl font-bold text-ink">
          Resultado del análisis: {summary.sourceFile}
        </h2>
        {summary.analyzedAt ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted tabular-nums">
            Analizado el {new Date(summary.analyzedAt).toLocaleString("es-ES")}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard label="Total de registros" value={summary.totalRecords} />
        <MetricCard label="Registros válidos" value={summary.validRecords} tone="good" />
        <MetricCard label="Registros inválidos" value={summary.invalidRecords} tone="bad" />
      </div>

      {summary.invalidRecords > 0 ? (
        <div className="flex flex-col gap-2.5 rounded-md border border-status-warn-line bg-status-warn-bg px-5 py-4 text-sm text-status-warn-ink">
          <p className="font-semibold">
            Se encontraron {summary.invalidRecords} registro(s) inválido(s) en el archivo:
          </p>
          <ul className="divide-y divide-status-warn-line/60">
            {invalidRulesWithIssues.length > 0 ? (
              invalidRulesWithIssues.map((rule) => (
                <li key={rule.rule} className="flex items-center justify-between gap-4 py-1.5">
                  <span>{rule.label}</span>
                  <span className="font-mono font-semibold tabular-nums">{rule.count}</span>
                </li>
              ))
            ) : (
              <li>No se pudo determinar el detalle por regla.</li>
            )}
          </ul>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <GroupTable
          id="csv-categories-caption"
          title="Desglose por categoría (registros válidos)"
          groups={summary.categories}
        />
        <GroupTable
          id="csv-statuses-caption"
          title="Desglose por estado (registros válidos)"
          groups={summary.statuses}
        />
      </div>

      <div className="flex flex-col gap-2.5">
        <h3 className="font-display text-base font-bold text-ink">
          Índice de satisfacción (tickets cerrados)
        </h3>
        <Card padding="md" className="space-y-4">
          <p className="text-sm text-muted">
            {summary.satisfaction.scoredTickets} de {summary.satisfaction.closedTickets} tickets
            cerrados tienen puntuación registrada. Promedio:{" "}
            <span className="font-mono font-semibold text-ink tabular-nums">
              {summary.satisfaction.averageScore.toFixed(2)} / 5.00
            </span>
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {summary.satisfaction.distribution.map((entry) => (
              <div
                key={entry.score}
                className="flex flex-col items-center gap-1 rounded-md border border-line bg-bg-alt/60 px-2 py-3"
              >
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  Puntuación {entry.score}
                </span>
                <span className="font-display text-xl font-bold text-ink tabular-nums">
                  {entry.count}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
