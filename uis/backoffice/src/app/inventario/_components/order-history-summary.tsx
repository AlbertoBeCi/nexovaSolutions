"use client";

import { useMemo } from "react";

import type { InventoryOrder } from "../../../types/inventory";
import { Card } from "../../_components/ui";
import { summarizeInventoryOrders } from "../_lib/inventory-order-summary";

export function OrderHistorySummary({ orders }: { orders: InventoryOrder[] }) {
  const summary = useMemo(() => summarizeInventoryOrders(orders), [orders]);

  return (
    <section aria-label="Resumen de movimientos" className="grid gap-4 sm:grid-cols-2">
      <Card padding="md" className="space-y-1.5">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
          Entradas
        </h2>
        <p className="font-display text-2xl font-bold text-status-ok-ink tabular-nums">
          {summary.inboundQuantity.toLocaleString("es-ES")} unidades
        </p>
        <p className="font-mono text-xs text-muted tabular-nums">
          {summary.inboundCount} movimientos · Valencia {summary.byOffice.Valencia.inbound} · Miami{" "}
          {summary.byOffice.Miami.inbound}
        </p>
      </Card>
      <Card padding="md" className="space-y-1.5">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted">
          Salidas
        </h2>
        <p className="font-display text-2xl font-bold text-ink tabular-nums">
          {summary.outboundQuantity.toLocaleString("es-ES")} unidades
        </p>
        <p className="font-mono text-xs text-muted tabular-nums">
          {summary.outboundCount} movimientos · Valencia {summary.byOffice.Valencia.outbound} · Miami{" "}
          {summary.byOffice.Miami.outbound}
        </p>
      </Card>
    </section>
  );
}
