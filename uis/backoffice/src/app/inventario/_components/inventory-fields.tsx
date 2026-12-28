"use client";

import {
  INVENTORY_OFFICES,
  INVENTORY_OFFICE_LABELS,
  type InventoryAsset,
  type InventoryOffice,
} from "../../../types/inventory";
import { buttonStyles, FIELD_BASE_CLASS, LABEL_BASE_CLASS } from "../../_components/ui";

export const INVENTORY_FIELD_CLASS = FIELD_BASE_CLASS;
export const INVENTORY_LABEL_CLASS = LABEL_BASE_CLASS;
export const INVENTORY_BUTTON_CLASS = buttonStyles("primary", "md", "w-fit");
export const INVENTORY_SECONDARY_BUTTON_CLASS = buttonStyles("secondary", "sm", "w-fit");
export const INVENTORY_ERROR_CLASS =
  "rounded-md border border-status-err-line bg-status-err-bg px-4 py-3 text-sm text-status-err-ink";
export const INVENTORY_SUCCESS_CLASS =
  "rounded-md border border-status-ok-line bg-status-ok-bg px-4 py-3 text-sm font-medium text-status-ok-ink";

export function ProductSelect({
  products,
  value,
  onChange,
  disabled,
}: {
  products: InventoryAsset[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <label className={INVENTORY_LABEL_CLASS}>
      Producto
      <select
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className={`cursor-pointer ${INVENTORY_FIELD_CLASS}`}
      >
        <option value="">Selecciona un producto</option>
        {products.map((product) => (
          <option key={product.id} value={product.id}>
            {product.name} · {product.sku} · {INVENTORY_OFFICE_LABELS[product.office]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function OfficeSelect({
  value,
  onChange,
  disabled,
}: {
  value: InventoryOffice;
  onChange: (value: InventoryOffice) => void;
  disabled: boolean;
}) {
  return (
    <label className={INVENTORY_LABEL_CLASS}>
      Oficina del movimiento
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as InventoryOffice)}
        disabled={disabled}
        className={`cursor-pointer ${INVENTORY_FIELD_CLASS}`}
      >
        {INVENTORY_OFFICES.map((office) => (
          <option key={office} value={office}>
            {INVENTORY_OFFICE_LABELS[office]}
          </option>
        ))}
      </select>
    </label>
  );
}
