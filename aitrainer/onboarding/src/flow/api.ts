// ============================================================
// API real: Edge Functions de Supabase
// ============================================================

import type {
  API, LeadDraft, ResumeLead, Task, Referrer, InviteResult,
  FieldMotionStatus, MinuteResult, Entorno,
} from "./types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";
const FN = (name: string) => `${SUPABASE_URL}/functions/v1/${name}`;
const minuteFlow = (flow: string) =>
  flow === "residencial" ? "residential" : flow === "comercial" ? "commercial" : flow;

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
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
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error((data && (data.error || data.message || data.reason)) || `HTTP ${res.status}`);
  return data as T;
}

export const realAPI: API = {
  iniciar: async (datos) => {
    return apiJson<{ token: string; paso: string; estado: string }>(FN("onboarding-progreso"), {
      method: "POST",
      body: JSON.stringify({ action: "iniciar", ...datos }),
    });
  },

  guardarPaso: async (token, paso, datos) => {
    await apiJson(FN("onboarding-progreso"), {
      method: "POST",
      body: JSON.stringify({ action: "guardar", token, paso, datos }),
    });
  },

  buscarProgreso: async (cedula, email) => {
    return apiJson<{ token: string; paso: string; estado: string }>(FN("onboarding-progreso"), {
      method: "POST",
      body: JSON.stringify({ action: "buscar", cedula, email }),
    });
  },

  estadoCedula: async (cedula) => {
    const data = await apiJson<{ estado: "en_progreso" | "finalizado" | null }>(FN("onboarding-progreso"), {
      method: "POST",
      body: JSON.stringify({ action: "estado_cedula", cedula }),
    });
    return data.estado ?? null;
  },

  get: async (token) => {
    const data = await apiJson<any>(`${SUPABASE_URL}/rest/v1/rpc/onboarding_get`, {
      method: "POST",
      body: JSON.stringify({ p_token: token }),
    });
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.error) return null;
    return row as ResumeLead;
  },

  fieldmotionStart: async (nombre, email): Promise<InviteResult> => {
    const data = await apiJson<any>(FN("fieldmotion-onboarding-start"), {
      method: "POST",
      body: JSON.stringify({ nombre, email, website: "" }),
    });
    return {
      externalId: String(data.external_id ?? ""),
      statusToken: String(data.status_token ?? ""),
      inviteUrl: data.invite_url,
      estado: data.estado,
      invitationComplete: data.invited === 0 || data.invited === "0",
    };
  },

  fieldmotionStatus: async (statusToken, externalId): Promise<FieldMotionStatus> => {
    const data = await apiJson<any>(`${FN("fieldmotion-onboarding-status")}?external_id=${encodeURIComponent(externalId)}`, {
      headers: { Authorization: `Bearer ${statusToken}` },
    });
    return {
      estado: String(data.estado ?? data.fieldmotion_status ?? "pending"),
      invitationComplete: data.invited === 0 || data.invited === "0",
    };
  },

  minuteCreate: async (token, email, password, flow): Promise<MinuteResult> => {
    return apiJson<MinuteResult>(FN("minute-account-create"), {
      method: "POST",
      body: JSON.stringify({ token, email, password, flow: minuteFlow(flow) }),
    });
  },

  minuteLogin: async (token, email, password, flow): Promise<MinuteResult> => {
    return apiJson<MinuteResult>(FN("minute-account-create"), {
      method: "POST",
      body: JSON.stringify({ mode: "login", token, email, password, flow: minuteFlow(flow) }),
    });
  },

  minuteResetPassword: async (token, email): Promise<MinuteResult> => {
    return apiJson<MinuteResult>(FN("minute-account-create"), {
      method: "POST",
      body: JSON.stringify({ mode: "reset", token, email }),
    });
  },

  activarHeadmount: async (token, codigo) => {
    return apiJson<{ ok: boolean; reason: string; codigo?: string }>(
      `${SUPABASE_URL}/rest/v1/rpc/onboarding_activar_headmount`,
      { method: "POST", body: JSON.stringify({ p_token: token, p_codigo: codigo }) }
    );
  },

  submit: async (draft: LeadDraft, token) => {
    return apiJson<{ id: string }>(FN("onboarding-submit"), {
      method: "POST",
      body: JSON.stringify({
        token,
        headmountChoice: draft.headmountChoice,
        headmountOrder: draft.headmountOrder || null,
        headmountPaid: Boolean(draft.headmountPaid),
        oficina: draft.office ?? null,
        contratoHash: draft.contratoHash ?? null,
        contratoFirmadoAt: draft.contratoFirmadoAt ?? null,
      }),
    });
  },

  tasks: async (type: Entorno) => {
    const data = await apiJson<{ tasks: Task[] }>(`${FN("fieldmotion-tasks")}?type=${type}`);
    return data.tasks ?? [];
  },

  referrers: async () => {
    try {
      const data = await apiJson<{ referrers: Referrer[] }>(FN("rooster-internos"));
      return data.referrers ?? [];
    } catch {
      return [];
    }
  },

  reset: () => {
    localStorage.removeItem("byp_onboarding_draft");
    localStorage.removeItem("byp_onboarding_token");
    localStorage.removeItem("byp_onboarding_status_token");
    sessionStorage.removeItem("byp_onboarding_password");
  },
};
