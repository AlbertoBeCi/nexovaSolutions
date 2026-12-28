/**
 * NEXOVA SOLUTIONS - application/_components/nav-links.tsx
 * Navegación unificada de la plataforma interna (Operativa · Inteligencia · Analítica).
 * Enlaces internos con <Link>; enlaces a Backoffice con <a> usando NEXT_PUBLIC_BACKOFFICE_URL.
 * El módulo "Desempeño de negocio" solo se muestra a usuarios con rol admin.
 */

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { getCurrentUser, logout } from "@/lib/auth-api";
import { getToken, subscribeToken } from "@/lib/auth-storage";
import type { User, UserRole } from "@/types/auth";

const BACKOFFICE_URL = (
  process.env.NEXT_PUBLIC_BACKOFFICE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  manager: "Responsable",
  user: "Operador",
};

interface NavItem {
  id: string;
  index: string;
  href: string;
  label: string;
  external?: boolean;
  adminOnly?: boolean;
  matchPrefix?: string;
  exact?: boolean;
  badgeText?: string;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Operativa",
    items: [
      {
        id: "pipeline",
        index: "01",
        href: `${BACKOFFICE_URL}/`,
        label: "Pipeline",
        external: true,
        badgeText: "BO",
      },
      {
        id: "incidents",
        index: "02",
        href: "/incidents",
        label: "Incidencias",
        matchPrefix: "/incidents",
      },
      {
        id: "suppliers",
        index: "03",
        href: "/suppliers",
        label: "Proveedores",
        matchPrefix: "/suppliers",
      },
      {
        id: "inventory",
        index: "04",
        href: `${BACKOFFICE_URL}/backoffice/inventory/products`,
        label: "Inventario",
        external: true,
        badgeText: "BO",
      },
    ],
  },
  {
    heading: "Inteligencia",
    items: [
      {
        id: "assistant",
        index: "05",
        href: `${BACKOFFICE_URL}/asistente`,
        label: "Asistente IA",
        external: true,
        badgeText: "BO",
      },
    ],
  },
  {
    heading: "Analítica",
    items: [
      {
        id: "telemetry",
        index: "06",
        href: `${BACKOFFICE_URL}/telemetry`,
        label: "Telemetría",
        external: true,
        badgeText: "BO",
      },
      {
        id: "reporting",
        index: "07",
        href: `${BACKOFFICE_URL}/reporting`,
        label: "Desempeño de negocio",
        external: true,
        adminOnly: true,
        badgeText: "BO",
      },
    ],
  },
];

function getHasSessionSnapshot(): boolean {
  return Boolean(getToken());
}

function getHasSessionServerSnapshot(): boolean {
  return false;
}

function isItemActive(pathname: string, item: NavItem): boolean {
  if (item.external) return false;
  if (item.matchPrefix) {
    return pathname === item.matchPrefix || pathname.startsWith(`${item.matchPrefix}/`);
  }
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function useSessionUser(): { hasSession: boolean; user: User | null } {
  const hasSession = useSyncExternalStore(
    subscribeToken,
    getHasSessionSnapshot,
    getHasSessionServerSnapshot
  );
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!hasSession) return;
    let active = true;
    getCurrentUser()
      .then((resolved) => {
        if (active) setUser(resolved);
      })
      .catch(() => {
        if (active) setUser(null);
      });
    return () => {
      active = false;
    };
  }, [hasSession]);

  return { hasSession, user: hasSession ? user : null };
}

const ITEM_BASE_VERTICAL =
  "group flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const ITEM_ACTIVE_VERTICAL = "bg-accent font-medium text-accent-ink";
const ITEM_IDLE_VERTICAL = "text-muted hover:bg-bg-alt hover:text-ink";

const ITEM_BASE_HORIZONTAL =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const ITEM_ACTIVE_HORIZONTAL = "border-accent bg-accent font-medium text-accent-ink";
const ITEM_IDLE_HORIZONTAL = "border-line bg-surface text-muted hover:border-accent hover:text-ink";

function renderExternalArrow() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className="h-3 w-3 shrink-0 opacity-65"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 4h6v6M12 4L4 12" />
    </svg>
  );
}

export function NavLinks({
  orientation = "vertical",
}: {
  orientation?: "vertical" | "horizontal";
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { hasSession, user } = useSessionUser();
  const isAdmin = user?.role === "admin";

  function handleLogout() {
    logout();
    router.push("/login");
  }

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || isAdmin),
  })).filter((group) => group.items.length > 0);

  if (orientation === "horizontal") {
    return (
      <nav
        aria-label="Navegación de módulos"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <Link
          href="/"
          aria-current={pathname === "/" ? "page" : undefined}
          className={`${ITEM_BASE_HORIZONTAL} ${
            pathname === "/" ? ITEM_ACTIVE_HORIZONTAL : ITEM_IDLE_HORIZONTAL
          }`}
        >
          Inicio
        </Link>
        {visibleGroups.flatMap((group) =>
          group.items.map((item) => {
            const active = isItemActive(pathname, item);
            const cls = `${ITEM_BASE_HORIZONTAL} ${
              active ? ITEM_ACTIVE_HORIZONTAL : ITEM_IDLE_HORIZONTAL
            }`;
            const content = (
              <>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? "text-accent-ink/80" : "text-accent"
                  }`}
                  aria-hidden="true"
                >
                  {item.index}
                </span>
                <span>{item.label}</span>
                {item.external ? renderExternalArrow() : null}
              </>
            );
            return item.external ? (
              <a
                key={item.id}
                href={item.href}
                title="Abrir en Backoffice"
                className={cls}
              >
                {content}
              </a>
            ) : (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cls}
              >
                {content}
              </Link>
            );
          })
        )}

        {hasSession ? (
          <>
            <Link
              href="/account/profile"
              aria-current={pathname.startsWith("/account") ? "page" : undefined}
              className={`${ITEM_BASE_HORIZONTAL} ${
                pathname.startsWith("/account")
                  ? ITEM_ACTIVE_HORIZONTAL
                  : ITEM_IDLE_HORIZONTAL
              }`}
            >
              Mi cuenta
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className={`${ITEM_BASE_HORIZONTAL} ${ITEM_IDLE_HORIZONTAL}`}
            >
              Salir
            </button>
          </>
        ) : (
          <Link
            href="/login"
            aria-current={pathname === "/login" ? "page" : undefined}
            className={`${ITEM_BASE_HORIZONTAL} ${
              pathname === "/login" ? ITEM_ACTIVE_HORIZONTAL : ITEM_IDLE_HORIZONTAL
            }`}
          >
            Acceder
          </Link>
        )}
      </nav>
    );
  }

  return (
    <div className="flex flex-1 flex-col justify-between gap-6">
      <nav aria-label="Navegación principal" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <Link
            href="/"
            aria-current={pathname === "/" ? "page" : undefined}
            className={`${ITEM_BASE_VERTICAL} ${
              pathname === "/" ? ITEM_ACTIVE_VERTICAL : ITEM_IDLE_VERTICAL
            }`}
          >
            <span>Inicio de Operaciones</span>
          </Link>
        </div>

        {visibleGroups.map((group) => (
          <div key={group.heading} className="flex flex-col gap-1">
            <p className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted">
              {group.heading}
            </p>
            {group.items.map((item) => {
              const active = isItemActive(pathname, item);
              const cls = `${ITEM_BASE_VERTICAL} ${
                active ? ITEM_ACTIVE_VERTICAL : ITEM_IDLE_VERTICAL
              }`;
              const inner = (
                <>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? "text-accent-ink/80" : "text-accent"
                      }`}
                      aria-hidden="true"
                    >
                      {item.index}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.external ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.06em] opacity-75">
                      {item.badgeText ?? null}
                      {renderExternalArrow()}
                    </span>
                  ) : null}
                </>
              );

              return item.external ? (
                <a
                  key={item.id}
                  href={item.href}
                  title="Abrir en Backoffice"
                  className={cls}
                >
                  {inner}
                </a>
              ) : (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cls}
                >
                  {inner}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bloque inferior de cuenta/sesión */}
      <div className="border-t border-line pt-4">
        {hasSession ? (
          <div className="space-y-3 rounded-md border border-line bg-surface p-3">
            <div className="min-w-0 space-y-1">
              <p className="truncate text-xs font-semibold text-ink">
                {user?.profile?.name ?? user?.email ?? "Sesión activa"}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-sm border border-status-ok-line bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-accent">
                  {user ? ROLE_LABELS[user.role] : "Verificando…"}
                </span>
                {user?.profile?.name ? (
                  <span className="truncate font-mono text-[10px] text-muted">
                    {user.email}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-1.5 border-t border-line pt-2.5">
              <Link
                href="/account/profile"
                aria-current={pathname.startsWith("/account") ? "page" : undefined}
                className={`flex-1 rounded-sm px-2 py-1 text-center text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  pathname.startsWith("/account")
                    ? "bg-accent text-accent-ink"
                    : "border border-line bg-bg text-ink hover:border-accent hover:bg-accent-soft"
                }`}
              >
                Mi cuenta
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 rounded-sm border border-line bg-bg px-2 py-1 text-xs font-medium text-muted transition-colors duration-150 hover:border-status-err-line hover:bg-status-err-bg hover:text-status-err-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Salir
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 rounded-md border border-line bg-surface p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              Acceso interno
            </p>
            <Link
              href="/login"
              aria-current={pathname === "/login" ? "page" : undefined}
              className="inline-flex w-full items-center justify-center rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink transition-colors duration-150 hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Iniciar sesión
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
