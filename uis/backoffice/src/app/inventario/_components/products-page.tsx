"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { getInventoryProducts } from "../../../services/inventory-api";
import {
  INVENTORY_CATEGORY_LABELS,
  INVENTORY_OFFICES,
  INVENTORY_OFFICE_LABELS,
  type InventoryAsset,
  type InventoryOffice,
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
  TableSkeleton,
} from "../../_components/ui";
import { StockIndicator } from "./stock-indicator";
import { track } from "../../../services/telemetry";
import { uuid } from "../../../services/telemetry-context";

type ProductsResult =
  | { key: string; status: "success"; products: InventoryAsset[] }
  | { key: string; status: "error"; message: string };

function ProductsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const officeParam = searchParams.get("office");
  const office: InventoryOffice | "" = INVENTORY_OFFICES.includes(officeParam as InventoryOffice)
    ? (officeParam as InventoryOffice)
    : "";
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<ProductsResult | null>(null);
  const lastOffice = useRef<string | null>(null);
  const requestKey = JSON.stringify({ office, reloadToken });
  const loading = result === null || result.key !== requestKey;
  const products = !loading && result.status === "success" ? result.products : [];
  const error = !loading && result.status === "error" ? result.message : null;

  useEffect(() => {
    let cancelled = false;
    getInventoryProducts(office || undefined)
      .then((data) => {
        if (!cancelled) {
          setResult({ key: requestKey, status: "success", products: data });
          if (lastOffice.current !== office) {
            const changed = lastOffice.current !== null;
            lastOffice.current = office;
            if (office || changed) {
              track("filter_applied", {
                route_template: "/backoffice/inventory/products",
                filter_keys: office ? ["office"] : [],
                result_count: data.length,
                filter_id: uuid(),
              });
            }
          }
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            status: "error",
            message: cause instanceof Error ? cause.message : "No se pudo cargar el inventario.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [office, requestKey]);

  function setOffice(value: string) {
    const query = new URLSearchParams(searchParams.toString());
    if (value) query.set("office", value);
    else query.delete("office");
    const queryString = query.toString();
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false });
  }

  return (
    <main className="flex flex-col gap-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <SectionKicker index="04">Operativa · Stock derivado por órdenes</SectionKicker>
          <p className="text-sm text-muted">
            Las existencias se calculan a partir de entradas menos salidas trazables. No se editan
            directamente.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={buttonStyles("primary", "sm")} href="/backoffice/inventory/orders/inbound">
            Registrar entrada
          </Link>
          <Link className={buttonStyles("secondary", "sm")} href="/backoffice/inventory/orders/outbound">
            Registrar salida
          </Link>
          <Link className={buttonStyles("secondary", "sm")} href="/backoffice/inventory/orders">
            Ver historial
          </Link>
        </div>
      </div>

      <Card padding="sm" className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <label htmlFor="inventory-office-filter" className={`${LABEL_BASE_CLASS} mb-1.5`}>
            Oficina
          </label>
          <select
            id="inventory-office-filter"
            value={office}
            onChange={(event) => setOffice(event.target.value)}
            className={`cursor-pointer ${FIELD_BASE_CLASS}`}
          >
            <option value="">Todas las oficinas</option>
            {INVENTORY_OFFICES.map((value) => (
              <option key={value} value={value}>
                {INVENTORY_OFFICE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {!loading && !error ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted tabular-nums">
            {products.length} {products.length === 1 ? "producto" : "productos"} · Valencia EUR / Miami USD
          </p>
        ) : null}
      </Card>

      {loading ? <TableSkeleton rows={5} columns={5} label="Cargando productos…" /> : null}

      {error ? (
        <ErrorState
          title="No se pudo cargar el inventario"
          message={error}
          onRetry={() => setReloadToken((value) => value + 1)}
        />
      ) : null}

      {!loading && !error && products.length === 0 ? (
        <EmptyState
          kicker="Sin resultados"
          title="No hay productos para la oficina seleccionada."
          description="Cambia el filtro de oficina o registra nuevos movimientos cuando el catálogo esté disponible."
          action={
            office ? (
              <button
                type="button"
                onClick={() => setOffice("")}
                className={buttonStyles("secondary", "sm")}
              >
                Ver todas las oficinas
              </button>
            ) : undefined
          }
        />
      ) : null}

      {!loading && !error && products.length > 0 ? (
        <ResponsiveTable
          captionId="inventory-products-caption"
          caption="Catálogo de inventario y existencias actuales"
        >
          <thead>
            <tr>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Producto
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Categoría
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Oficina
              </th>
              <th scope="col" className={TABLE_HEAD_CELL_CLASS}>
                Stock actual
              </th>
              <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>
                Acciones
              </th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id} className="transition-colors duration-150 hover:bg-bg-alt/40">
                <th scope="row" className={TABLE_CELL_CLASS}>
                  <span className="block font-semibold text-ink">{product.name}</span>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    SKU: {product.sku}
                  </span>
                </th>
                <td data-label="Categoría" className={`${TABLE_CELL_CLASS} text-muted`}>
                  {INVENTORY_CATEGORY_LABELS[product.category]}
                </td>
                <td data-label="Oficina" className={TABLE_CELL_CLASS}>
                  <Badge tone="neutral" mono>
                    {INVENTORY_OFFICE_LABELS[product.office]}
                  </Badge>
                </td>
                <td data-label="Stock" className={TABLE_CELL_CLASS}>
                  <StockIndicator stock={product.currentStock} />
                </td>
                <td data-label="Acciones" className={`${TABLE_CELL_CLASS} text-right`}>
                  <div className="flex justify-end gap-3 whitespace-nowrap">
                    <Link
                      className="rounded-sm font-medium text-accent underline-offset-4 hover:text-accent-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      href={`/backoffice/inventory/orders/inbound?producto=${product.id}`}
                    >
                      Entrada
                    </Link>
                    <Link
                      className="rounded-sm font-medium text-accent underline-offset-4 hover:text-accent-strong hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      href={`/backoffice/inventory/orders/outbound?producto=${product.id}`}
                    >
                      Salida
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </ResponsiveTable>
      ) : null}
    </main>
  );
}

export default function InventoryProductsPage() {
  return (
    <Suspense
      fallback={<TableSkeleton rows={5} columns={5} label="Cargando inventario…" />}
    >
      <ProductsView />
    </Suspense>
  );
}
