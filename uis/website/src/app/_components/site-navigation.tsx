import Link from "next/link";

const NAV_ITEMS = [
  { href: "/#inicio", label: "Inicio" },
  { href: "/#servicios", label: "Servicios" },
  { href: "/talento", label: "Talento" },
  { href: "/#contacto", label: "Contacto" },
];

/** Enlaces compartidos por las dos presentaciones de SiteHeader. */
export function SiteNavigation({
  variant,
  onNavigate,
}: {
  variant: "desktop" | "mobile";
  onNavigate?: () => void;
}) {
  const className =
    variant === "desktop"
      ? "rounded-sm px-2 py-1 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      : "rounded-md px-3 py-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

  return NAV_ITEMS.map((item) => (
    <Link key={item.href} href={item.href} onClick={onNavigate} className={className}>
      {item.label}
    </Link>
  ));
}
