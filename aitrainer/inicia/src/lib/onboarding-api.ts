/**
 * Edge Functions del onboarding (mismas que usa aitrainer/onboarding).
 * El lead queda registrado aquí para que el pool de portal-app lo vea con su badge.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

const fn = (name: string) => `${SUPABASE_URL}/functions/v1/${name}`;

export type HeadmountChoice = "comodato" | "comprar" | "propio";
export type MinuteFlow = "residencial" | "comercial";

export interface MinuteResult {
  ok: boolean;
  status?: string;
  email?: string;
  password?: string;
  error?: string;
  note?: string;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const d = data as { error?: string; message?: string; reason?: string } | null;
    throw new Error(d?.error || d?.message || d?.reason || `HTTP ${res.status}`);
  }
  return data as T;
}

const minuteFlow = (flow: MinuteFlow) => (flow === "residencial" ? "residential" : "commercial");

export function iniciarRegistro(datos: {
  nombre: string;
  email: string;
  cedula: string;
  nacionalidad: "V" | "E";
}) {
  return post<{ token: string; paso: string; estado: string }>(fn("onboarding-progreso"), {
    action: "iniciar",
    ...datos,
  });
}

export function confirmarCompraHeadmount(token: string, codigo: string) {
  return post<{ ok: boolean; reason?: string }>(fn("onboarding-progreso"), {
    action: "confirmar_compra_inicia",
    token,
    codigo,
  });
}

export function guardarPasoRegistro(token: string, paso: string, datos: Record<string, unknown>) {
  return post<unknown>(fn("onboarding-progreso"), { action: "guardar", token, paso, datos });
}

export function finalizarRegistro(
  token: string,
  datos: {
    headmountChoice: HeadmountChoice;
    contratoHash?: string | null;
    contratoFirmadoAt?: string | null;
  },
) {
  return post<{ id: string }>(fn("onboarding-submit"), {
    token,
    flujo: "inicia",
    headmountChoice: datos.headmountChoice,
    headmountOrder: null,
    headmountPaid: false,
    oficina: null,
    contratoHash: datos.contratoHash ?? null,
    contratoFirmadoAt: datos.contratoFirmadoAt ?? null,
  });
}

export function crearCuentaMinute(token: string, email: string, password: string, flow: MinuteFlow) {
  return post<MinuteResult>(fn("minute-account-create"), {
    token,
    email,
    password,
    flow: minuteFlow(flow),
  });
}

export function iniciarSesionMinute(token: string, email: string, password: string, flow: MinuteFlow) {
  return post<MinuteResult>(fn("minute-account-create"), {
    mode: "login",
    token,
    email,
    password,
    flow: minuteFlow(flow),
  });
}

export function activarHeadmount(token: string, codigo: string) {
  return post<{ ok: boolean; reason: string; codigo?: string }>(
    `${SUPABASE_URL}/rest/v1/rpc/onboarding_activar_headmount`,
    { p_token: token, p_codigo: codigo },
  );
}

export async function hashContrato(firma: string, firmadoAt: string): Promise<string | null> {
  try {
    const data = new TextEncoder().encode(`contrato-comodato-v1|${firma}|${firmadoAt}`);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export async function estadoCedula(cedula: string): Promise<"en_progreso" | "finalizado" | null> {
  const d = await post<{ estado: "en_progreso" | "finalizado" | null }>(fn("onboarding-progreso"), {
    action: "estado_cedula",
    cedula,
  });
  return d.estado ?? null;
}

export function buscarProgreso(cedula: string, email: string) {
  return post<{ token: string; paso: string; estado: string }>(fn("onboarding-progreso"), {
    action: "buscar",
    cedula,
    email,
  });
}

export async function obtenerRegistro(token: string): Promise<Record<string, unknown> | null> {
  const data = await post<unknown>(`${SUPABASE_URL}/rest/v1/rpc/onboarding_get`, { p_token: token });
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return null;
  return row as Record<string, unknown>;
}
