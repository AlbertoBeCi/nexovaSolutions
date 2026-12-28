/**
 * NEXOVA SOLUTIONS - app/_components/require-auth.tsx
 * Envuelve una pagina que necesita sesion activa: si no hay token, o la API
 * lo rechaza (401), limpia el storage y redirige a /login. Client component
 * porque depende de localStorage y de una llamada a la API al montar.
 *
 * `children` puede ser un nodo normal, o una funcion (currentUser) => nodo
 * si la pagina necesita los datos del usuario ya autenticado (evita que
 * cada pagina protegida repita su propio GET /auth/me).
 */
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { getCurrentUser, logout } from "@/lib/auth-api";
import type { User } from "@/types/auth";
import { Card, SectionKicker, Skeleton } from "./ui";

export function RequireAuth({
  children,
}: {
  children: React.ReactNode | ((currentUser: User) => React.ReactNode);
}) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let cancelled = false;

    getCurrentUser()
      .then((currentUser) => {
        if (cancelled) return;
        setUser(currentUser);
      })
      .catch(() => {
        if (cancelled) return;
        logout();
        router.replace("/login");
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!user) {
    return (
      <main className="mx-auto flex min-h-[55vh] w-full max-w-md items-center justify-center px-4 py-10">
        <Card padding="lg" className="w-full space-y-4">
          <div role="status" aria-live="polite" className="space-y-3">
            <SectionKicker>Sesión interna</SectionKicker>
            <p className="font-display text-lg font-bold text-ink">Comprobando sesión…</p>
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        </Card>
      </main>
    );
  }

  return <>{typeof children === "function" ? children(user) : children}</>;
}
