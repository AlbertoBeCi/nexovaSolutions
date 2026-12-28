/**
 * NEXOVA SOLUTIONS - suppliers/_components/supplier-table.tsx
 * Tabla del directorio: nombre, país, categorías, tarifa (editable), estado
 * (insignia) y acciones rápidas (activar/suspender, eliminar).
 */

"use client";

import {
  Badge,
  Button,
  ResponsiveTable,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
} from "@/app/_components/ui";
import {
  CATEGORY_LABELS,
  COUNTRY_LABELS,
  STATUS_LABELS,
  type Supplier,
} from "@/types/supplier";
import { RateEditor } from "./rate-editor";
import { StatusBadge } from "./status-badge";

const renewalFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  // La fecha llega como YYYY-MM-DD (sin hora): se formatea en UTC para no
  // mostrar el día anterior en husos horarios negativos (sede de Miami).
  timeZone: "UTC",
});

export function SupplierTable({
  suppliers,
  busyId,
  onSaveRate,
  onToggleStatus,
  onDelete,
}: {
  suppliers: Supplier[];
  busyId: number | null;
  onSaveRate: (supplier: Supplier, monthlyRate: number) => Promise<void>;
  onToggleStatus: (supplier: Supplier) => void;
  onDelete: (supplier: Supplier) => void;
}) {
  return (
    <ResponsiveTable captionId="suppliers-table-caption" caption="Directorio de proveedores">
      <thead>
        <tr>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Nombre</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>País</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Categorías</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Tarifa mensual</th>
          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Estado</th>
          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
            <span className="sr-only">Acciones</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {suppliers.map((supplier) => {
          const busy = busyId === supplier.id;
          const nextStatus = supplier.status === "active" ? "suspended" : "active";
          return (
            <tr
              key={supplier.id}
              className="align-top transition-colors duration-150 hover:bg-bg-alt/40"
            >
              <td data-label="Nombre" className={TABLE_CELL_CLASS}>
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-ink">{supplier.name}</span>
                  {supplier.contactEmail && (
                    <span className="font-mono text-xs text-muted">{supplier.contactEmail}</span>
                  )}
                  {supplier.contractRenewalDate && (
                    <span className="font-mono text-xs text-muted tabular-nums">
                      Renovación: {renewalFormatter.format(new Date(supplier.contractRenewalDate))}
                    </span>
                  )}
                  {supplier.notes && (
                    <span className="max-w-64 text-xs text-muted">{supplier.notes}</span>
                  )}
                </div>
              </td>
              <td data-label="País" className={`${TABLE_CELL_CLASS} whitespace-nowrap text-muted`}>
                {COUNTRY_LABELS[supplier.country]}
              </td>
              <td data-label="Categorías" className={TABLE_CELL_CLASS}>
                <ul className="flex flex-wrap gap-1">
                  {supplier.categories.map((category) => (
                    <li key={category}>
                      <Badge tone="neutral">{CATEGORY_LABELS[category]}</Badge>
                    </li>
                  ))}
                </ul>
              </td>
              <td data-label="Tarifa mensual" className={TABLE_CELL_CLASS}>
                <RateEditor
                  supplier={supplier}
                  disabled={busy}
                  onSave={(monthlyRate) => onSaveRate(supplier, monthlyRate)}
                />
              </td>
              <td data-label="Estado" className={TABLE_CELL_CLASS}>
                <StatusBadge status={supplier.status} />
              </td>
              <td data-label="Acciones" className={TABLE_CELL_CLASS}>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onToggleStatus(supplier)}
                    disabled={busy}
                    aria-label={`${nextStatus === "active" ? "Activar" : "Suspender"} a ${supplier.name}`}
                    title={`Cambiar a «${STATUS_LABELS[nextStatus]}»`}
                  >
                    {nextStatus === "active" ? "Activar" : "Suspender"}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={() => onDelete(supplier)}
                    disabled={busy}
                    aria-label={`Eliminar a ${supplier.name}`}
                  >
                    Eliminar
                  </Button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </ResponsiveTable>
  );
}
