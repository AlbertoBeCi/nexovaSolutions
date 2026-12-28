/**
 * NEXOVA SOLUTIONS - suppliers/_components/status-badge.tsx
 * Insignia de estado del proveedor: verde «Activo», ámbar «Suspendido».
 */

import { Badge } from "@/app/_components/ui";
import { STATUS_LABELS, type SupplierStatus } from "@/types/supplier";

const STATUS_TONE: Record<SupplierStatus, "success" | "warning"> = {
  active: "success",
  suspended: "warning",
};

export function StatusBadge({ status }: { status: SupplierStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {STATUS_LABELS[status]}
    </Badge>
  );
}
