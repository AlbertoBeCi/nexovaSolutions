import Link from "next/link";
import { buttonStyles } from "../../_components/ui";

const INVENTORY_LINKS = [
  { href: "/backoffice/inventory/products", label: "Productos" },
  { href: "/backoffice/inventory/orders/inbound", label: "Registrar entrada" },
  { href: "/backoffice/inventory/orders/outbound", label: "Registrar salida" },
  { href: "/backoffice/inventory/orders", label: "Historial" },
] as const;

export function InventoryNavigation() {
  return (
    <nav
      aria-label="Sección de inventario"
      className="flex flex-wrap items-center gap-2 border-b border-line pb-4"
    >
      {INVENTORY_LINKS.map((item) => (
        <Link key={item.href} href={item.href} className={buttonStyles("secondary", "sm")}>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
