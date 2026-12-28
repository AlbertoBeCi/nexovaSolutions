/**
 * NEXOVA SOLUTIONS - suppliers/_components/supplier-filters.tsx
 * Filtros de país y categoría del directorio. Controlado: el estado vive en
 * la URL (?country=&category=) y lo gestiona SuppliersDirectory.
 */

"use client";

import { Card, FIELD_BASE_CLASS, LABEL_BASE_CLASS, buttonStyles } from "@/app/_components/ui";
import {
  CATEGORY_LABELS,
  COUNTRY_LABELS,
  SUPPLIER_CATEGORIES,
  SUPPLIER_COUNTRIES,
  isSupplierCategory,
  isSupplierCountry,
  type SupplierFilters,
} from "@/types/supplier";

export function SupplierFiltersBar({
  filters,
  onChange,
}: {
  filters: SupplierFilters;
  onChange: (filters: SupplierFilters) => void;
}) {
  const hasFilters = filters.country !== null || filters.category !== null;

  return (
    <Card padding="sm" className="flex flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <label className={`${LABEL_BASE_CLASS} sm:min-w-44`}>
        País
        <select
          value={filters.country ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onChange({ ...filters, country: isSupplierCountry(value) ? value : null });
          }}
          className={FIELD_BASE_CLASS}
        >
          <option value="">Todos los países</option>
          {SUPPLIER_COUNTRIES.map((country) => (
            <option key={country} value={country}>
              {COUNTRY_LABELS[country]}
            </option>
          ))}
        </select>
      </label>

      <label className={`${LABEL_BASE_CLASS} sm:min-w-52`}>
        Categoría
        <select
          value={filters.category ?? ""}
          onChange={(event) => {
            const value = event.target.value;
            onChange({ ...filters, category: isSupplierCategory(value) ? value : null });
          }}
          className={FIELD_BASE_CLASS}
        >
          <option value="">Todas las categorías</option>
          {SUPPLIER_CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
        </select>
      </label>

      {hasFilters && (
        <button
          type="button"
          onClick={() => onChange({ country: null, category: null })}
          className={buttonStyles("ghost", "sm", "w-fit self-start sm:self-end")}
        >
          Limpiar filtros
        </button>
      )}
    </Card>
  );
}
