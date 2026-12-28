/**
 * NEXOVA SOLUTIONS - suppliers/_components/suppliers-directory.tsx
 * Directorio de proveedores: los filtros viven en la URL (?country=&category=)
 * y cada cambio vuelve a pedir GET /suppliers sin recargar la página. Las
 * acciones rápidas sustituyen la fila con la respuesta de la API, así que la
 * insignia y la tarifa cambian en cuanto la petición tiene éxito.
 */

"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  deleteSupplier,
  listSuppliers,
  updateSupplierRate,
  updateSupplierStatus,
} from "@/lib/suppliers-api";
import {
  STATUS_LABELS,
  formatMonthlyRate,
  isSupplierCategory,
  isSupplierCountry,
  matchesFilters,
  type Supplier,
  type SupplierFilters,
} from "@/types/supplier";
import {
  Button,
  EmptyState,
  ErrorState,
  SuccessBanner,
  TableSkeleton,
} from "@/app/_components/ui";
import { SupplierFiltersBar } from "./supplier-filters";
import { SupplierForm } from "./supplier-form";
import { SupplierTable } from "./supplier-table";

interface QueryResult {
  key: string;
  suppliers: Supplier[];
  errorMessage: string | null;
}

interface Notice {
  kind: "success" | "error";
  text: string;
}

export function SuppliersDirectory() {
  const searchParams = useSearchParams();
  const countryParam = searchParams.get("country");
  const categoryParam = searchParams.get("category");
  const filters = useMemo<SupplierFilters>(
    () => ({
      country: isSupplierCountry(countryParam) ? countryParam : null,
      category: isSupplierCategory(categoryParam) ? categoryParam : null,
    }),
    [countryParam, categoryParam]
  );

  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${filters.country ?? ""}|${filters.category ?? ""}|${reloadToken}`;
  const [result, setResult] = useState<QueryResult | null>(null);
  const loading = result?.key !== requestKey;

  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let cancelled = false;

    listSuppliers(filters)
      .then((suppliers) => {
        if (!cancelled) setResult({ key: requestKey, suppliers, errorMessage: null });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setResult({
            key: requestKey,
            suppliers: [],
            errorMessage:
              err instanceof Error ? err.message : "No se pudo cargar el directorio de proveedores.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [requestKey, filters]);

  function handleFiltersChange(next: SupplierFilters) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.country) params.set("country", next.country);
    else params.delete("country");
    if (next.category) params.set("category", next.category);
    else params.delete("category");

    const query = params.toString();
    // Integrado con el router de Next: useSearchParams se actualiza sin recargar.
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }

  function updateSuppliers(transform: (suppliers: Supplier[]) => Supplier[]) {
    setResult((current) => current && { ...current, suppliers: transform(current.suppliers) });
  }

  function replaceSupplier(updated: Supplier) {
    updateSuppliers((suppliers) => suppliers.map((s) => (s.id === updated.id ? updated : s)));
  }

  /** Propaga el error a RateEditor para que lo muestre en la propia fila. */
  async function handleSaveRate(supplier: Supplier, monthlyRate: number) {
    const updated = await updateSupplierRate(supplier.id, monthlyRate);
    replaceSupplier(updated);
    setNotice({
      kind: "success",
      text: `Tarifa de ${updated.name} actualizada a ${formatMonthlyRate(updated.monthlyRate, updated.currency)}.`,
    });
  }

  async function handleToggleStatus(supplier: Supplier) {
    const nextStatus = supplier.status === "active" ? "suspended" : "active";
    setBusyId(supplier.id);
    setNotice(null);
    try {
      const updated = await updateSupplierStatus(supplier.id, nextStatus);
      replaceSupplier(updated);
      setNotice({
        kind: "success",
        text: `${updated.name} ahora está «${STATUS_LABELS[updated.status]}».`,
      });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "No se pudo cambiar el estado del proveedor.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(supplier: Supplier) {
    if (!window.confirm(`¿Eliminar a ${supplier.name}? Esta acción no se puede deshacer.`)) return;

    setBusyId(supplier.id);
    setNotice(null);
    try {
      await deleteSupplier(supplier.id);
      updateSuppliers((suppliers) => suppliers.filter((s) => s.id !== supplier.id));
      setNotice({ kind: "success", text: `${supplier.name} se ha eliminado del directorio.` });
    } catch (err) {
      setNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "No se pudo eliminar el proveedor.",
      });
    } finally {
      setBusyId(null);
    }
  }

  function handleCreated(supplier: Supplier) {
    setShowForm(false);
    if (matchesFilters(supplier, filters)) {
      updateSuppliers((suppliers) => [...suppliers, supplier]);
      setNotice({ kind: "success", text: `${supplier.name} se ha registrado.` });
    } else {
      setNotice({
        kind: "success",
        text: `${supplier.name} se ha registrado, pero no aparece en la lista porque no coincide con los filtros activos.`,
      });
    }
  }

  const hasFilters = filters.country !== null || filters.category !== null;
  const suppliers = result?.suppliers ?? [];
  const count = suppliers.length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <SupplierFiltersBar filters={filters} onChange={handleFiltersChange} />
        {!showForm && (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setNotice(null);
              setShowForm(true);
            }}
            className="w-fit shrink-0"
          >
            Registrar proveedor
          </Button>
        )}
      </div>

      {showForm && <SupplierForm onCreated={handleCreated} onCancel={() => setShowForm(false)} />}

      <div aria-live="polite">
        {notice?.kind === "success" && <SuccessBanner message={notice.text} />}
      </div>
      {notice?.kind === "error" && (
        <ErrorState title="No se pudo completar la acción" message={notice.text} />
      )}

      {loading && !result && <TableSkeleton rows={5} columns={6} label="Cargando proveedores…" />}

      {!loading && result?.errorMessage && (
        <ErrorState
          title="No se pudo cargar el directorio de proveedores"
          message={result.errorMessage}
          onRetry={() => setReloadToken((token) => token + 1)}
        />
      )}

      {result && !result.errorMessage && (
        <section aria-busy={loading} className={`flex flex-col gap-3 ${loading ? "opacity-60" : ""}`}>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted tabular-nums">
            {loading
              ? "Actualizando…"
              : `${count} ${count === 1 ? "proveedor" : "proveedores"}${hasFilters ? " con los filtros aplicados" : ""}`}
          </p>
          {count > 0 ? (
            <SupplierTable
              suppliers={suppliers}
              busyId={busyId}
              onSaveRate={handleSaveRate}
              onToggleStatus={handleToggleStatus}
              onDelete={handleDelete}
            />
          ) : (
            <EmptyState
              kicker="Directorio · Proveedores"
              title={
                hasFilters
                  ? "Ningún proveedor coincide con los filtros"
                  : "Sin proveedores registrados"
              }
              description={
                hasFilters
                  ? "Ajusta o limpia los filtros de país y categoría para volver a ver contratos activos o suspendidos."
                  : "Da de alta el primer proveedor de España (EUR) o Estados Unidos (USD) para gestionar tarifas y renovaciones."
              }
              action={
                hasFilters ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleFiltersChange({ country: null, category: null })}
                  >
                    Limpiar filtros
                  </Button>
                ) : !showForm ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setNotice(null);
                      setShowForm(true);
                    }}
                  >
                    Registrar proveedor
                  </Button>
                ) : undefined
              }
            />
          )}
        </section>
      )}
    </div>
  );
}
