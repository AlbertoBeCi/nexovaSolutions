"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";

import { createInboundOrder } from "../../../services/inventory-api";
import { Card, ErrorState, SectionKicker, Skeleton, SuccessBanner } from "../../_components/ui";
import {
  INVENTORY_BUTTON_CLASS,
  INVENTORY_FIELD_CLASS,
  INVENTORY_LABEL_CLASS,
  OfficeSelect,
  ProductSelect,
} from "./inventory-fields";
import { useInventoryProducts } from "../_hooks/use-inventory-products";
import type { InventoryOffice } from "../../../types/inventory";
import { useInventoryTelemetry } from "../_hooks/use-inventory-telemetry";
import { withTelemetryRequest } from "../../../services/telemetry-context";

export function InboundOrderForm({ initialProductId }: { initialProductId: string }) {
  const {
    loading: productsLoading,
    products,
    error: productsError,
    retry: retryProducts,
  } = useInventoryProducts();
  const [selectedId, setSelectedId] = useState(initialProductId);
  const [officeOverride, setOfficeOverride] = useState<InventoryOffice | null>(null);
  const [quantity, setQuantity] = useState("");
  const [supplier, setSupplier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const product = useMemo(
    () => products.find((item) => String(item.id) === selectedId) ?? null,
    [products, selectedId]
  );
  const office = officeOverride ?? product?.office ?? "Valencia";
  const telemetry = useInventoryTelemetry("inbound", product?.id ?? null, office);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const amount = Number(quantity);
    if (!product) {
      telemetry.invalid("product_id", "required");
      setErrorMessage("Selecciona un producto del inventario.");
      return;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      telemetry.invalid("quantity", Number.isSafeInteger(amount) ? "out_of_range" : "invalid_type");
      setErrorMessage("La cantidad debe ser un número entero mayor que cero.");
      return;
    }
    if (!supplier.trim()) {
      telemetry.invalid("supplier", "required");
      setErrorMessage("Indica el proveedor de la entrega.");
      return;
    }
    if (supplier.trim().length > 160) {
      telemetry.invalid("supplier", "out_of_range");
      setErrorMessage("El proveedor no puede superar los 160 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await withTelemetryRequest(telemetry.submitted(), () =>
        createInboundOrder({
          assetId: product.id,
          quantity: amount,
          supplier: supplier.trim(),
          office,
        })
      );
      setSuccessMessage(
        `Entrada de ${created.quantity} unidades de «${product.name}» registrada correctamente.`
      );
      telemetry.completed();
      setQuantity("");
      setSupplier("");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo confirmar el registro. Consulta el historial antes de volver a intentarlo."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex flex-col gap-6 pb-8">
      <div className="space-y-1">
        <SectionKicker index="04">Inventario · Nueva orden de entrada</SectionKicker>
        <p className="text-sm text-muted">
          Registra una entrega recibida para actualizar las existencias del producto de forma
          trazable.
        </p>
      </div>

      {productsLoading ? (
        <Card padding="lg" className="max-w-2xl space-y-3">
          <span role="status" className="sr-only">
            Cargando productos…
          </span>
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : null}

      {productsError ? (
        <ErrorState
          title="No se pudieron cargar los productos"
          message={productsError}
          onRetry={retryProducts}
        />
      ) : null}

      {!productsLoading && !productsError && products.length === 0 ? (
        <Card padding="md" subtle>
          <p className="text-sm text-muted">
            No hay productos disponibles. Añade un producto al inventario antes de registrar una
            entrada.
          </p>
        </Card>
      ) : null}

      {!productsLoading && !productsError && products.length > 0 ? (
        <Card padding="lg" className="max-w-2xl">
          <form
            onChangeCapture={telemetry.interact}
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col gap-5"
          >
            <ProductSelect
              products={products}
              value={product ? selectedId : ""}
              disabled={submitting}
              onChange={(value) => {
                setSelectedId(value);
                setOfficeOverride(null);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
            />
            <label className={INVENTORY_LABEL_CLASS}>
              Cantidad recibida
              <input
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                required
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                disabled={submitting}
                className={`${INVENTORY_FIELD_CLASS} font-mono tabular-nums`}
              />
            </label>
            <label className={INVENTORY_LABEL_CLASS}>
              Proveedor de la entrega
              <input
                type="text"
                maxLength={160}
                required
                value={supplier}
                onChange={(event) => setSupplier(event.target.value)}
                disabled={submitting}
                className={INVENTORY_FIELD_CLASS}
              />
            </label>
            <OfficeSelect value={office} onChange={setOfficeOverride} disabled={submitting} />

            <p className="rounded-md border border-line bg-bg-alt/50 px-3.5 py-2.5 text-xs text-muted">
              La fecha y la persona que registra la entrada se asignan automáticamente. El control
              de variaciones de costo unitario (&gt; 10 %) se evalúa en el servidor por moneda de
              oficina (Valencia EUR · Miami USD).
            </p>

            {errorMessage ? (
              <ErrorState title="No se pudo registrar la entrada" message={errorMessage} />
            ) : null}

            {successMessage ? (
              <div className="space-y-2">
                <SuccessBanner message={successMessage} />
                <Link
                  className="inline-block text-sm font-medium text-accent underline underline-offset-4 hover:text-accent-strong"
                  href="/backoffice/inventory/orders"
                >
                  Ver historial →
                </Link>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting || !product}
              className={INVENTORY_BUTTON_CLASS}
            >
              {submitting ? "Guardando entrada…" : "Registrar entrada"}
            </button>
          </form>
        </Card>
      ) : null}
    </main>
  );
}
