"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { getInventoryOrders } from "../../../services/inventory-api";
import {
  INVENTORY_EXIT_TYPE_LABELS,
  INVENTORY_OFFICES,
  INVENTORY_OFFICE_LABELS,
  INVENTORY_ORDER_TYPE_LABELS,
  type InventoryOffice,
  type InventoryOrder,
  type InventoryOrderType,
} from "../../../types/inventory";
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
} from "../../_components/ui";
import { OrderHistorySummary } from "./order-history-summary";

type OrdersResult =
  | { key: string; status: "success"; orders: InventoryOrder[] }
  | { key: string; status: "error"; message: string };

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha no disponible";
  return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function OrderHistoryView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const officeParam = searchParams.get("office");
  const office: InventoryOffice | "" = INVENTORY_OFFICES.includes(officeParam as InventoryOffice)
    ? (officeParam as InventoryOffice)
    : "";
  const typeParam = searchParams.get("tipo");
  const orderType: InventoryOrderType | "" =
    typeParam === "inbound" || typeParam === "outbound" ? typeParam : "";
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<OrdersResult | null>(null);
  const requestKey = JSON.stringify({ office, reloadToken });
  const loading = result === null || result.key !== requestKey;
  const allOrders = !loading && result.status === "success" ? result.orders : [];
  const orders = orderType ? allOrders.filter((order) => order.orderType === orderType) : allOrders;
  const error = !loading && result.status === "error" ? result.message : null;

  useEffect(() => {
    let cancelled = false;
    getInventoryOrders(office || undefined)
      .then((data) => {
        if (!cancelled) setResult({ key: requestKey, status: "success", orders: data });
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            status: "error",
            message: cause instanceof Error ? cause.message : "No se pudo cargar el historial.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [office, requestKey]);

  function updateFilter(key: "office" | "tipo", value: string) {
    const query = new URLSearchParams(searchParams.toString());
    if (value) query.set(key, value);
    else query.delete(key);
    const queryString = query.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
  }

  return (
    <main className="flex flex-col gap-6 pb-8">
      <div className="space-y-1">
        <SectionKicker index="04">Trazabilidad · Órdenes registradas</SectionKicker>
        <p className="text-sm text-muted">
          Entradas y salidas agrupadas por tipo y oficina, con producto y persona responsable.
        </p>
      </div>

      <Card padding="sm">
        <section aria-label="Filtros del historial" className="grid gap-3 sm:max-w-xl sm:grid-cols-2">
          <label className={LABEL_BASE_CLASS}>
            Oficina
            <select
              value={office}
              onChange={(event) => updateFilter("office", event.target.value)}
              className={`cursor-pointer ${FIELD_BASE_CLASS}`}
            >
              <option value="">Todas las oficinas</option>
              {INVENTORY_OFFICES.map((value) => (
                <option key={value} value={value}>
                  {INVENTORY_OFFICE_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className={LABEL_BASE_CLASS}>
            Tipo de movimiento
            <select
              value={orderType}
              onChange={(event) => updateFilter("tipo", event.target.value)}
              className={`cursor-pointer ${FIELD_BASE_CLASS}`}
            >
              <option value="">Entradas y salidas</option>
              <option value="inbound">Entradas</option>
              <option value="outbound">Salidas</option>
            </select>
          </label>
        </section>
      </Card>

      {!loading && !error ? <OrderHistorySummary orders={allOrders} /> : null}

      {loading ? <TableSkeleton rows={5} columns={6} label="Cargando historial…" /> : null}

      {error ? (
        <ErrorState
          title="No se pudo cargar el historial"
          message={error}
          onRetry={() => setReloadToken((value) => value + 1)}
        />
      ) : null}

      {!loading && !error && orders.length === 0 ? (
        <EmptyState
          kicker="Sin movimientos"
          title={
            allOrders.length === 0
              ? "Todavía no hay movimientos de inventario."
              : "No hay movimientos para los filtros seleccionados."
          }
          description={
            allOrders.length === 0
              ? "Registra una orden de entrada o salida para comenzar la trazabilidad."
              : "Ajusta los filtros de oficina o tipo de movimiento."
          }
          action={
            allOrders.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  updateFilter("office", "");
                  updateFilter("tipo", "");
                }}
                className={buttonStyles("secondary", "sm")}
              >
                Limpiar filtros
              </button>
            ) : undefined
          }
        />
      ) : null}

      {!loading && !error && orders.length > 0 ? (
        <ResponsiveTable
          captionId="inventory-orders-caption"
          caption="Historial de órdenes de entrada y salida"
        >
          <thead>
            <tr>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Fecha
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Movimiento
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Producto
              </th>
              <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
                Cantidad
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Oficina
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Creado por
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Detalle
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr
                key={`${order.orderType}-${order.id}`}
                className="transition-colors duration-150 hover:bg-bg-alt/40"
              >
                <td
                  data-label="Fecha"
                  className={`${TABLE_CELL_CLASS} whitespace-nowrap font-mono text-xs text-muted tabular-nums`}
                >
                  {formatDate(order.createdAt)}
                </td>
                <td data-label="Movimiento" className={TABLE_CELL_CLASS}>
                  <Badge tone={order.orderType === "inbound" ? "success" : "warning"} mono>
                    {INVENTORY_ORDER_TYPE_LABELS[order.orderType]}
                  </Badge>
                </td>
                <th scope="row" className={TABLE_CELL_CLASS}>
                  <span className="block font-semibold text-ink">{order.asset.name}</span>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    SKU: {order.asset.sku}
                  </span>
                </th>
                <td
                  data-label="Cantidad"
                  className={`${TABLE_NUM_CELL_CLASS} font-semibold ${
                    order.orderType === "inbound" ? "text-status-ok-ink" : "text-ink"
                  }`}
                >
                  {order.orderType === "inbound" ? "+" : "−"}
                  {order.quantity}
                </td>
                <td data-label="Oficina" className={TABLE_CELL_CLASS}>
                  <Badge tone="neutral" mono>
                    {INVENTORY_OFFICE_LABELS[order.office]}
                  </Badge>
                </td>
                <td data-label="Creado por" className={`${TABLE_CELL_CLASS} text-muted`}>
                  {order.creatorName ? order.creatorName : "Usuario no disponible"}
                </td>
                <td data-label="Detalle" className={`${TABLE_CELL_CLASS} text-muted`}>
                  {order.orderType === "inbound"
                    ? `Proveedor: ${order.supplier ?? "No indicado"}`
                    : `${order.exitType ? INVENTORY_EXIT_TYPE_LABELS[order.exitType] : "Salida"}${
                        order.assignedTo ? ` · ${order.assignedTo}` : ""
                      }`}
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      ) : null}
    </main>
  );
}

export default function InventoryHistoryPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={5} columns={6} label="Cargando historial…" />}>
      <OrderHistoryView />
    </Suspense>
  );
}
