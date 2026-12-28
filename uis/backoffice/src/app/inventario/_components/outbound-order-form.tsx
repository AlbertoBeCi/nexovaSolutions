"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";

import {
  createOutboundOrder,
  getInventoryProduct,
  inventoryErrorStatus,
} from "../../../services/inventory-api";
import {
  INVENTORY_EXIT_TYPES,
  INVENTORY_EXIT_TYPE_LABELS,
  type InventoryExitType,
  type InventoryOffice,
} from "../../../types/inventory";
import { Card, ErrorState, SectionKicker, Skeleton, SuccessBanner } from "../../_components/ui";
import { useInventoryProducts } from "../_hooks/use-inventory-products";
import { useProductStock } from "../_hooks/use-product-stock";
import { useInventoryTelemetry } from "../_hooks/use-inventory-telemetry";
import { withTelemetryRequest } from "../../../services/telemetry-context";
import { getOutboundStockWarning } from "../_lib/outbound-stock-warning";
import { StockIndicator } from "./stock-indicator";
import {
  INVENTORY_BUTTON_CLASS,
  INVENTORY_FIELD_CLASS,
  INVENTORY_LABEL_CLASS,
  OfficeSelect,
  ProductSelect,
} from "./inventory-fields";

export function OutboundOrderForm({ initialProductId }: { initialProductId: string }) {
  const {
    loading: productsLoading,
    products,
    error: productsError,
    retry: retryProducts,
  } = useInventoryProducts();
  const [selectedId, setSelectedId] = useState(initialProductId);
  const [officeOverride, setOfficeOverride] = useState<InventoryOffice | null>(null);
  const [quantity, setQuantity] = useState("");
  const [exitType, setExitType] = useState<InventoryExitType>("consumption");
  const [assignedTo, setAssignedTo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkingStock, setCheckingStock] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const product = useMemo(
    () => products.find((item) => String(item.id) === selectedId) ?? null,
    [products, selectedId]
  );
  const office = officeOverride ?? product?.office ?? "Valencia";
  const telemetry = useInventoryTelemetry("outbound", product?.id ?? null, office);
  const {
    loading: stockLoading,
    product: stockProduct,
    error: stockError,
    retry: retryStock,
  } = useProductStock(product?.id ?? null);
  const stockWarning = stockProduct
    ? getOutboundStockWarning(quantity, stockProduct.currentStock)
    : null;
  const exceedsAvailableStock = stockWarning !== null;
  const quantityDescriptionIds = [
    stockWarning ? "outbound-stock-warning" : null,
    quantityError ? "outbound-quantity-error" : null,
  ]
    .filter(Boolean)
    .join(" ");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setQuantityError(null);
    setSuccessMessage(null);
    const amount = Number(quantity);
    if (!product) {
      telemetry.invalid("product_id", "required");
      setErrorMessage("Selecciona un producto del inventario.");
      return;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      telemetry.invalid("quantity", Number.isSafeInteger(amount) ? "out_of_range" : "invalid_type");
      setQuantityError("La cantidad debe ser un número entero mayor que cero.");
      return;
    }
    if (stockProduct && amount > stockProduct.currentStock) {
      telemetry.invalid("quantity", "out_of_range");
      setQuantityError(
        `Stock insuficiente: hay ${stockProduct.currentStock} unidades disponibles y has solicitado ${amount}.`
      );
      return;
    }
    if (exitType === "allocation" && !assignedTo.trim()) {
      telemetry.invalid("assigned_to", "required");
      setErrorMessage("Indica a quién se asigna el producto.");
      return;
    }
    if (exitType === "allocation" && assignedTo.trim().length > 160) {
      telemetry.invalid("assigned_to", "out_of_range");
      setErrorMessage("El destinatario no puede superar los 160 caracteres.");
      return;
    }

    setSubmitting(true);
    setCheckingStock(true);
    try {
      const latestProduct = await getInventoryProduct(product.id);
      if (amount > latestProduct.currentStock) {
        telemetry.invalid("quantity", "out_of_range");
        setQuantityError(
          `Stock insuficiente: hay ${latestProduct.currentStock} unidades disponibles y has solicitado ${amount}.`
        );
        retryStock();
        return;
      }

      const created = await withTelemetryRequest(telemetry.submitted(), () =>
        createOutboundOrder({
          assetId: product.id,
          quantity: amount,
          exitType,
          assignedTo: exitType === "allocation" ? assignedTo.trim() : null,
          office,
        })
      );
      setSuccessMessage(
        `Salida de ${created.quantity} unidades de «${product.name}» registrada correctamente.`
      );
      telemetry.completed();
      setQuantity("");
      setAssignedTo("");
      retryStock();
    } catch (error) {
      const status = inventoryErrorStatus(error);
      const message =
        status === null
          ? "No se pudo confirmar si la salida se registró. Consulta el historial antes de volver a enviarla."
          : error instanceof Error
            ? error.message
            : "No se pudo registrar la salida.";
      if (status === 400) {
        setQuantityError(message);
        retryStock();
      } else {
        setErrorMessage(message);
      }
    } finally {
      setCheckingStock(false);
      setSubmitting(false);
    }
  }

  const canSubmit =
    !submitting &&
    !productsLoading &&
    !productsError &&
    products.length > 0 &&
    Boolean(product) &&
    !stockLoading &&
    !stockError &&
    stockProduct !== null &&
    stockProduct.currentStock > 0;

  return (
    <main className="flex flex-col gap-6 pb-8">
      <div className="space-y-1">
        <SectionKicker index="04">Inventario · Nueva orden de salida</SectionKicker>
        <p className="text-sm text-muted">
          Registra una asignación o un consumo comprobando antes las existencias en tiempo real.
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
            No hay productos disponibles para registrar una salida.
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
                setQuantityError(null);
                setSuccessMessage(null);
              }}
            />

            {!product ? (
              <p className="text-xs text-muted">
                Selecciona un producto para consultar sus existencias.
              </p>
            ) : null}

            {product && stockLoading ? (
              <p role="status" className="font-mono text-xs text-muted">
                Consultando existencias…
              </p>
            ) : null}

            {product && stockError ? (
              <ErrorState
                title="No se pudieron comprobar las existencias"
                message={stockError}
                onRetry={retryStock}
                retryLabel="Actualizar existencias"
              />
            ) : null}

            {stockProduct && !stockLoading && !checkingStock ? (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg-alt/55 px-4 py-3"
              >
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
                    Stock disponible
                  </span>
                  <StockIndicator stock={stockProduct.currentStock} />
                </div>
                <button
                  type="button"
                  onClick={retryStock}
                  disabled={submitting}
                  className="text-xs font-medium text-accent underline underline-offset-4 hover:text-accent-strong disabled:opacity-60"
                >
                  Actualizar existencias
                </button>
              </div>
            ) : null}

            <label className={INVENTORY_LABEL_CLASS}>
              Cantidad que sale
              <input
                id="outbound-quantity"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                required
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setErrorMessage(null);
                  setQuantityError(null);
                }}
                disabled={submitting || !stockProduct}
                aria-invalid={Boolean(quantityError || exceedsAvailableStock)}
                aria-describedby={quantityDescriptionIds || undefined}
                className={`${INVENTORY_FIELD_CLASS} font-mono tabular-nums`}
              />
              {exceedsAvailableStock ? (
                <span
                  id="outbound-stock-warning"
                  role="alert"
                  className="font-sans text-xs font-medium normal-case tracking-normal text-status-err-ink"
                >
                  {stockWarning}
                </span>
              ) : null}
              {quantityError ? (
                <span
                  id="outbound-quantity-error"
                  role="alert"
                  className="font-sans text-xs font-medium normal-case tracking-normal text-status-err-ink"
                >
                  {quantityError}
                </span>
              ) : null}
            </label>

            <label className={INVENTORY_LABEL_CLASS}>
              Tipo de salida
              <select
                value={exitType}
                onChange={(event) => {
                  setExitType(event.target.value as InventoryExitType);
                  setAssignedTo("");
                  setErrorMessage(null);
                }}
                disabled={submitting}
                className={`cursor-pointer ${INVENTORY_FIELD_CLASS}`}
              >
                {INVENTORY_EXIT_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {INVENTORY_EXIT_TYPE_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>

            {exitType === "allocation" ? (
              <label className={INVENTORY_LABEL_CLASS}>
                Asignar a
                <input
                  type="text"
                  maxLength={160}
                  required
                  value={assignedTo}
                  onChange={(event) => {
                    setAssignedTo(event.target.value);
                    setErrorMessage(null);
                  }}
                  disabled={submitting}
                  className={INVENTORY_FIELD_CLASS}
                />
              </label>
            ) : null}

            <OfficeSelect value={office} onChange={setOfficeOverride} disabled={submitting} />
            <p className="text-xs text-muted">
              La fecha y la persona que registra la salida se asignan automáticamente.
            </p>

            {checkingStock ? (
              <p role="status" className="font-mono text-xs text-accent">
                Verificando existencias antes de guardar…
              </p>
            ) : null}

            {errorMessage ? (
              <ErrorState title="No se pudo registrar la salida" message={errorMessage} />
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
              disabled={!canSubmit || exceedsAvailableStock}
              className={INVENTORY_BUTTON_CLASS}
            >
              {submitting ? "Guardando salida…" : "Registrar salida"}
            </button>
          </form>
        </Card>
      ) : null}
    </main>
  );
}
