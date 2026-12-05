/**
 * NEXOVA SOLUTIONS - lib/auth-storage.ts
 * La sesion real vive exclusivamente en la cookie HttpOnly emitida por el
 * backend (`nexova_session`). Este modulo solo conserva un indicador booleano
 * no sensible en sessionStorage para sincronizar la UI (`NavLinks`, telemetria)
 * sin exponer jamas el JWT en localStorage.
 */

const LEGACY_TOKEN_KEY = "nexova_auth_token";
const SESSION_HINT_KEY = "nexova_has_session";

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function subscribeToken(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    return window.sessionStorage.getItem(SESSION_HINT_KEY);
  } catch {
    return null;
  }
}

export function setToken(_token = "cookie"): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.sessionStorage.setItem(SESSION_HINT_KEY, "1");
  } catch {
    // almacenamiento no disponible
  }
  notify();
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    window.sessionStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignorar
  }
  notify();
}
