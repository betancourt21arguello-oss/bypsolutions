import type { ApiAuthResponse, AppSession, DailyCheckin, TodayShiftResponse } from "./types";

// BASE_URL termina en "/": "/aitrainer/app/" en el sitio principal,
// "/" en el subdominio app.bypsolutionsbpo.com (ver docs/app-subdominio.md).
export const API_BASE = `${import.meta.env.BASE_URL}api`;
const STORAGE_KEY = "byp_aitrainer_app_session_v1";
const CACHE_KEY = "byp_aitrainer_app_last_data_v1";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function loadStoredSession(): { session: AppSession; persist: boolean } | null {
  try {
    const rawLocal = localStorage.getItem(STORAGE_KEY);
    if (rawLocal) {
      const parsed = JSON.parse(rawLocal) as AppSession;
      if (parsed && parsed.email && (parsed.idToken || parsed.refreshToken)) {
        return { session: parsed, persist: true };
      }
    }
  } catch {
    // ignore storage access issues
  }
  try {
    const rawSess = sessionStorage.getItem(STORAGE_KEY);
    if (rawSess) {
      const parsed = JSON.parse(rawSess) as AppSession;
      if (parsed && parsed.email && (parsed.idToken || parsed.refreshToken)) {
        return { session: parsed, persist: false };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveStoredSession(session: AppSession, persist: boolean) {
  try {
    const serialized = JSON.stringify(session);
    if (persist) {
      localStorage.setItem(STORAGE_KEY, serialized);
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, serialized);
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CACHE_KEY);
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

export function loadCachedDashboard<T>(email: string): T | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY) || sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email: string; data: T };
    if (parsed && parsed.email === email && parsed.data) return parsed.data;
  } catch {
    // ignore
  }
  return null;
}

export function saveCachedDashboard<T>(email: string, data: T, persist: boolean) {
  try {
    const serialized = JSON.stringify({ email, data });
    if (persist) localStorage.setItem(CACHE_KEY, serialized);
    else sessionStorage.setItem(CACHE_KEY, serialized);
  } catch {
    // ignore
  }
}

async function parseJson(res: Response) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: "Respuesta inválida del servidor." };
  }
}

export async function loginWithMinute(
  email: string,
  password: string,
  month?: string,
): Promise<ApiAuthResponse> {
  const res = await fetch(`${API_BASE}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password, month }),
  });
  const body = await parseJson(res);
  if (!res.ok || !body.ok) {
    throw new ApiError(
      body.error || "No pudimos iniciar sesión. Verifica tus datos.",
      res.status,
      body.code,
    );
  }
  return body as ApiAuthResponse;
}

export async function fetchDashboard(
  session: AppSession,
  month?: string,
): Promise<ApiAuthResponse> {
  const res = await fetch(`${API_BASE}/dashboard`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.idToken}`,
    },
    body: JSON.stringify({ refreshToken: session.refreshToken, month }),
  });
  const body = await parseJson(res);
  if (!res.ok || !body.ok) {
    throw new ApiError(
      body.error || "No pudimos actualizar tu resumen.",
      res.status,
      body.code,
    );
  }
  const mergedSession: AppSession = {
    email: body.session?.email || session.email,
    idToken: body.session?.idToken || session.idToken,
    refreshToken: body.session?.refreshToken ?? session.refreshToken,
    expiresAt: body.session?.expiresAt ?? session.expiresAt,
  };
  return { ok: true, session: mergedSession, data: body.data };
}

export async function fetchTodayShift(session: AppSession): Promise<TodayShiftResponse> {
  const res = await fetch(`${API_BASE}/shift/today`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${session.idToken}`,
    },
  });
  const body = await parseJson(res);
  if (!res.ok || !body.ok) {
    throw new ApiError(body.error || "No se pudo consultar tu turno de hoy.", res.status, body.code);
  }
  return body.shift as TodayShiftResponse;
}

export async function startShift(
  session: AppSession,
  projectedHours: number,
): Promise<DailyCheckin> {
  const res = await fetch(`${API_BASE}/shift/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.idToken}`,
    },
    body: JSON.stringify({
      refreshToken: session.refreshToken,
      projected_hours: projectedHours,
    }),
  });
  const body = await parseJson(res);
  if (!res.ok || !body.ok) {
    throw new ApiError(body.error || "No se pudo iniciar la jornada.", res.status, body.code);
  }
  return body.shift as DailyCheckin;
}

export async function closeShift(
  session: AppSession,
  payload: { actual_hours?: number | null; note?: string | null },
): Promise<DailyCheckin> {
  const res = await fetch(`${API_BASE}/shift/logout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.idToken}`,
    },
    body: JSON.stringify({
      refreshToken: session.refreshToken,
      actual_hours: payload.actual_hours ?? null,
      note: payload.note ?? null,
    }),
  });
  const body = await parseJson(res);
  if (!res.ok || !body.ok) {
    throw new ApiError(body.error || "No se pudo cerrar la jornada.", res.status, body.code);
  }
  return body.shift as DailyCheckin;
}
