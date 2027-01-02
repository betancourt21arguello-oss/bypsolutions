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

/** Caminos del laboratorio de Inicia, en la forma que entiende el backend. */
export type CaminoInicia = "vanguardia" | "overclock" | "striker";

export function caminoInicia(valor: string | null | undefined): CaminoInicia | null {
  const c = String(valor || "").toLowerCase();
  return c === "vanguardia" || c === "overclock" || c === "striker" ? c : null;
}

/** `flow` es el camino legado del cuestionario; `camino` el del laboratorio. */
type CuentaMinuteArgs = MinuteFlow | { flow?: MinuteFlow; camino?: CaminoInicia | null };

function cuentaMinuteBody(token: string, email: string, password: string, args: CuentaMinuteArgs) {
  const a = typeof args === "string" ? { flow: args } : args;
  const body: Record<string, unknown> = { token, email, password, flow: minuteFlow(a.flow ?? "residencial") };
  // El camino manda: el servidor elige la organizacion de Minute (minute-orgs),
  // que es la misma deduccion que hace el boton "Firmar contrato" de la app.
  // Viaja como `org_camino` (no `camino`) para que una version antigua de la
  // Edge Function —que interpreta `camino` como modo directo y no guarda las
  // credenciales en el lead— ignore el campo sin romper el cierre zero-touch.
  if (a.camino) body.org_camino = a.camino;
  return body;
}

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

export function crearCuentaMinute(
  token: string,
  email: string,
  password: string,
  args: CuentaMinuteArgs,
) {
  return post<MinuteResult>(fn("minute-account-create"), cuentaMinuteBody(token, email, password, args));
}

export function iniciarSesionMinute(
  token: string,
  email: string,
  password: string,
  args: CuentaMinuteArgs,
) {
  return post<MinuteResult>(fn("minute-account-create"), {
    mode: "login",
    ...cuentaMinuteBody(token, email, password, args),
  });
}

/**
 * Garantiza la cuenta de Minute desde el backend (accion `asegurar_cuenta` de
 * onboarding-progreso). Idempotente: crea el alta si falta y, si la cuenta ya
 * existe pero no esta en la organizacion del camino, la realinea. La clave
 * nunca viaja al navegador: se recupera del Vault con el correo del lead.
 */
export function asegurarCuenta(token: string) {
  return post<{
    ok?: boolean;
    email?: string;
    org?: string | null;
    camino?: string | null;
    ya_existe?: boolean;
    estado?: string | null;
    error?: string;
  }>(fn("onboarding-progreso"), { action: "asegurar_cuenta", token });
}

export function activarHeadmount(token: string, codigo: string) {
  return post<{ ok: boolean; reason: string; codigo?: string }>(
    `${SUPABASE_URL}/rest/v1/rpc/onboarding_activar_headmount`,
    { p_token: token, p_codigo: codigo },
  );
}

export async function estadoCedula(cedula: string): Promise<"en_progreso" | "finalizado" | null> {
  const d = await post<{ estado: "en_progreso" | "finalizado" | null }>(fn("onboarding-progreso"), {
    action: "estado_cedula",
    cedula,
  });
  return d.estado ?? null;
}

/**
 * Estado + correo/nombre/paso del último registro de una cédula.
 * Es la acción que decide el camino del paso de identidad. Si la Edge Function
 * desplegada todavía no la conoce, rechaza y el llamador cae en `estadoCedula`.
 */
export function datosCedula(cedula: string) {
  return post<{
    estado: "en_progreso" | "finalizado" | null;
    email?: string | null;
    nombre?: string | null;
    paso?: string | null;
  }>(fn("onboarding-progreso"), { action: "datos_cedula", cedula });
}

/** Cambia el correo de un registro en curso. Requiere el token de la sesión. */
export function cambiarEmailRegistro(token: string, email: string) {
  return post<{ ok: boolean; email?: string }>(fn("onboarding-progreso"), {
    action: "cambiar_email",
    token,
    email,
  });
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
