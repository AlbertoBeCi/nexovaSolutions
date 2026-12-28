/** Client guard for pages that need an active Nexova session (verified via HttpOnly cookie). */
"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ApiRequestError } from "../../lib/api-client";
import { getLoginHref } from "../../lib/auth-navigation";
import { getCurrentUser } from "../../lib/auth-api";
import { clearToken } from "../../lib/auth-storage";
import { markTelemetryAuthReady } from "../../services/telemetry-context";
import type { User } from "../../types/auth";
import { Card, ErrorState, Skeleton } from "./ui";

type AuthResult =
  | { status: "ready"; user: User }
  | { status: "error"; message: string };

export function RequireAuth({
  children,
}: {
  children: React.ReactNode | ((currentUser: User) => React.ReactNode);
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [authResult, setAuthResult] = useState<AuthResult | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getCurrentUser()
      .then((user) => {
        if (!cancelled) setAuthResult({ status: "ready", user });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiRequestError && error.status === 401) {
          clearToken();
          router.replace(getLoginHref(`${pathname}${window.location.search}`));
          return;
        }
        setAuthResult({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "No se pudo comprobar la sesión. Inténtalo de nuevo.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, retryKey, router]);

  useEffect(() => {
    if (authResult?.status === "ready") markTelemetryAuthReady(pathname);
    return () => markTelemetryAuthReady(false);
  }, [authResult, pathname]);

  if (!authResult) {
    return (
      <main className="mx-auto flex min-h-[50vh] w-full max-w-4xl flex-col justify-center px-4 py-10 sm:px-6">
        <Card padding="lg" className="space-y-3">
          <p role="status" className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
            Comprobando sesión…
          </p>
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-4 w-2/3" />
        </Card>
      </main>
    );
  }

  if (authResult.status === "error") {
    return (
      <main className="mx-auto flex min-h-[50vh] w-full max-w-2xl flex-col justify-center px-4 py-10 sm:px-6">
        <ErrorState
          title="No se pudo verificar la sesión"
          message={authResult.message}
          onRetry={() => setRetryKey((value) => value + 1)}
        />
      </main>
    );
  }

  return <>{typeof children === "function" ? children(authResult.user) : children}</>;
}
