// ============================================================
// API real: llama a las Edge Functions y a Supabase (RPC)
// ============================================================

import type { API, LeadDraft, ResumeLead, Task, Referrer, InviteResult, FieldMotionStatus, MinuteResult, Entorno } from "./types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || "";
const FN = (name: string) => `${SUPABASE_URL}/functions/v1/${name}`;

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(path, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  return res;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, init);
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error((data && (data.error || data.message)) || `HTTP ${res.status}`);
  return data as T;
}

export const realAPI: API = {
  start: async (draft) => {
    const data = await apiJson<{ id: string; token: string; email: string }>(FN("onboarding-start"), {
      method: "POST",
      body: JSON.stringify({
        nombre: draft.nombre,
        email: draft.email,
        cedula: draft.cedula,
        nacionalidad: draft.nacionalidad,
        telefono: draft.telefono,
        fechaNacimiento: draft.fechaNacimiento,
        referidoPor: draft.referidoPor || undefined,
        equipo: draft.equipo,
        equipoVerificacion: draft.equipoVerificacion,
        entorno: draft.entorno,
      }),
    });
    return { token: data.token, id: data.id };
  },
  get: async (token) => {
    // Se usa el RPC onboarding_get (security definer, anon con token valido).
    const data = await apiJson<ResumeLead | { error?: string }>(`${SUPABASE_URL}/rest/v1/rpc/onboarding_get?p_token=${encodeURIComponent(token)}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, Prefer: "return=representation" },
    });
    if (data && !Array.isArray(data) && "error" in data) return null;
    const arr = Array.isArray(data) ? data : [data];
    return arr[0] ?? null;
  },
  fieldmotionStart: async (nombre, email) => {
    return apiJson<InviteResult>(FN("fieldmotion-onboarding-start"), {
      method: "POST",
      body: JSON.stringify({ nombre, email, website: "" }),
    });
  },
  fieldmotionStatus: async (_token, externalId) => {
    const statusToken = localStorage.getItem("byp_onboarding_status_token") || "";
    return apiJson<FieldMotionStatus>(`${FN("fieldmotion-onboarding-status")}?external_id=${encodeURIComponent(externalId ?? "")}`, {
      headers: { Authorization: `Bearer ${statusToken}` },
    });
  },
  minuteCreate: async (token, email, password, flow) => {
    return apiJson<MinuteResult>(FN("minute-account-create"), {
      method: "POST",
      body: JSON.stringify({ token, email, password, flow }),
    });
  },
  verifyOrder: async (orderId, email) => {
    return apiJson<{ verified: boolean; reason: string }>(FN("mercadolibre-verificar-orden"), {
      method: "POST",
      body: JSON.stringify({ orderId, email }),
    });
  },
  submit: async (_draft, token) => {
    return apiJson<{ id: string }>(FN("onboarding-submit"), {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },
  tasks: async (type) => {
    const data = await apiJson<{ tasks: Task[] }>(`${FN("fieldmotion-tasks")}?type=${type}`);
    return data.tasks ?? [];
  },
  referrers: async () => Promise.resolve([]),
  reset: () => {
    localStorage.removeItem("byp_onboarding_leads");
    localStorage.removeItem("byp_onboarding_token");
    localStorage.removeItem("byp_onboarding_status_token");
  },
};
