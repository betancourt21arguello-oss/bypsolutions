// ============================================================
// API del portal vincular (versión simplificada del onboarding)
//
// Flujo: solo se pide el correo. Al hacer clic en el botón se abre el popup
// de verificación de Field Motion (igual que PopupStep del onboarding: se
// abre la ventana, se navega a la invitación y se consulta el estado por
// polling hasta que la persona queda en el roster). Al completarse, el popup
// se cierra solo y se ejecuta `minute-account-create` en modo directo con
// el código residencial (Y265GFR4); como el portal no pide contraseña, el
// servidor la genera y la devuelve una sola vez en la respuesta.
//
// Nota: las funciones de Field Motion exigen Origin
// https://bypsolutionsbpo.com (ONBOARDING_ALLOWED_ORIGIN), igual que en el
// onboarding completo. Con ?sandbox=1 todo el flujo se simula en el
// navegador, sin llamadas reales (patrón del onboarding de ayer).
// ============================================================

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string) ||
  "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk";

const FN = (name: string) => `${SUPABASE_URL}/functions/v1/${name}`;

export const SANDBOX =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("sandbox") === "1";

/** Código de organización residencial (el mismo default del onboarding). */
export const RESIDENTIAL_CODE = "Y265GFR4";

export interface InviteResult {
  externalId: string;
  statusToken: string;
  inviteUrl?: string;
  estado?: string;
  invitationComplete?: boolean;
}

export interface FieldMotionStatus {
  estado: string;
  invitationComplete: boolean;
}

export interface MinuteDirectResult {
  ok: boolean;
  status?: "created" | "already_exists" | "error";
  email?: string;
  password?: string;
  reason?: string;
  error?: string;
  note?: string;
  httpStatus: number;
}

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
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(
      (data && (data.error || data.message || data.reason)) || `HTTP ${res.status}`
    );
  }
  return data as T;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ------------------------------------------------------------
// Nombre para Field Motion: el portal solo pide el correo, así que el
// nombre se deriva de la parte local (juan.perez@ -> "Juan Perez"). Solo se
// usa para guardar la solicitud/alias; la invitación se crea por correo.
// ------------------------------------------------------------
export function nombreDesdeEmail(email: string): string {
  const local = email.split("@")[0] || "";
  const palabras = local
    .replace(/[._+\-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/\s+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .filter((p) => p.length >= 2);
  const nombre = palabras.join(" ").trim();
  if (nombre.length >= 2) return nombre.slice(0, 120);
  const limpio = local.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ ]/g, " ").trim();
  return limpio.length >= 2 ? limpio.slice(0, 120) : "Colaborador BYP";
}

export async function fieldmotionStart(nombre: string, email: string): Promise<InviteResult> {
  if (SANDBOX) {
    await sleep(400);
    const externalId = `fm_${Math.random().toString(36).slice(2, 14)}`;
    return {
      externalId,
      statusToken: `st_${externalId}`,
      inviteUrl: `https://fieldmotion.mock/start?token=${externalId}&email=${encodeURIComponent(email)}&nombre=${encodeURIComponent(nombre)}`,
      estado: "invitado",
      invitationComplete: false,
    };
  }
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
}

export async function fieldmotionStatus(
  statusToken: string,
  externalId: string,
  sandboxDone?: () => boolean
): Promise<FieldMotionStatus> {
  if (SANDBOX) {
    await sleep(300);
    const done = Boolean(sandboxDone?.());
    return {
      estado: done ? "completado" : "invitado",
      invitationComplete: done,
    };
  }
  const data = await apiJson<any>(
    `${FN("fieldmotion-onboarding-status")}?external_id=${encodeURIComponent(externalId)}`,
    { headers: { Authorization: `Bearer ${statusToken}` } }
  );
  return {
    estado: String(data.estado ?? data.fieldmotion_status ?? "pending"),
    invitationComplete: data.invited === 0 || data.invited === "0",
  };
}

/** Crea la cuenta de Minute en modo residencial, sin pedir contraseña. */
/** Cuenta de Minute ya existente: valida su clave y la une a la organizacion residencial. */
export async function minuteLinkExistingResidential(
  email: string,
  password: string
): Promise<MinuteDirectResult> {
  if (SANDBOX) {
    await sleep(1100);
    return { ok: true, status: "joined", email, httpStatus: 200 };
  }

  const payload = JSON.stringify({
    mode: "direct-login",
    email: email.trim().toLowerCase(),
    password,
    code: RESIDENTIAL_CODE,
  });

  let res: Response;
  try {
    res = await fetch(FN("minute-account-create"), {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
      },
      body: payload,
      cache: "no-store",
    });
  } catch (e) {
    const proxyPath = window.location.pathname.includes("/colaboradores/vincular")
      ? "/aitrainer/colaboradores/vincular/api/minute-account-create"
      : "/aitrainer/vincular/api/minute-account-create";
    console.warn("minute-account-create (direct-login) directo falló, reintentando vía proxy same-origin:", e);
    res = await fetch(proxyPath, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      cache: "no-store",
    });
  }

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = { raw: text };
  }

  return {
    ok: Boolean(data?.ok) && res.ok,
    status: (data?.status as MinuteDirectResult["status"]) ?? undefined,
    email: (data?.email as string) ?? undefined,
    reason: (data?.reason as string) ?? undefined,
    error: (data?.error as string) ?? undefined,
    note: (data?.note as string) ?? undefined,
    httpStatus: res.status,
  };
}

export async function minuteCreateResidential(email: string): Promise<MinuteDirectResult> {
  if (SANDBOX) {
    await sleep(1100);
    return {
      ok: true,
      status: "created",
      email,
      password: "ByPsandbox123",
      httpStatus: 200,
    };
  }

  const payload = JSON.stringify({
    mode: "direct",
    email: email.trim().toLowerCase(),
    code: RESIDENTIAL_CODE,
    // Sin password: el servidor genera una y la devuelve en la respuesta.
  });

  let res: Response;
  try {
    res = await fetch(FN("minute-account-create"), {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
      },
      body: payload,
      cache: "no-store",
    });
  } catch (e) {
    // Si el preflight CORS falla antes del POST, reintentar en el mismo
    // origen contra la Pages Function proxy (misma Edge Function detrás).
    const proxyPath = window.location.pathname.includes("/colaboradores/vincular")
      ? "/aitrainer/colaboradores/vincular/api/minute-account-create"
      : "/aitrainer/vincular/api/minute-account-create";
    console.warn("minute-account-create directo falló, reintentando vía proxy same-origin:", e);
    res = await fetch(proxyPath, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      cache: "no-store",
    });
  }

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    data = { raw: text };
  }

  return {
    ok: Boolean(data?.ok) && res.ok,
    status: (data?.status as MinuteDirectResult["status"]) ?? undefined,
    email: (data?.email as string) ?? undefined,
    password: (data?.password as string) ?? undefined,
    reason: (data?.reason as string) ?? undefined,
    error: (data?.error as string) ?? undefined,
    note: (data?.note as string) ?? undefined,
    httpStatus: res.status,
  };
}
