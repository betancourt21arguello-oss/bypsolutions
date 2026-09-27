import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;

export async function uploadFileToSupabase(
  bucket: string,
  path: string,
  file: File
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: true,
  });
  if (error) {
    const detail =
      (error as any).message ||
      (error as any).error_description ||
      JSON.stringify(error);
    throw new Error(`Upload a bucket "${bucket}" falló (${error.status ?? "?"}): ${detail}`);
  }
  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path);
  return pub.publicUrl;
}

export async function signIn(
  email: string,
  password: string
): Promise<{ data: any; error: any }> {
  if (!supabase) throw new Error("Supabase not configured");
  return supabase.auth.signInWithPassword({ email, password });
}

export async function getSession(): Promise<{ data: any; error: any }> {
  if (!supabase) throw new Error("Supabase not configured");
  return supabase.auth.getSession();
}

export async function registerUser(
  email: string,
  password: string
): Promise<{ userId?: string; error?: string }> {
  if (!supabase) return { error: "Supabase not configured" };
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message?.toLowerCase().includes("already registered")) {
      return { error: "already_exists" };
    }
    return { error: error.message };
  }
  return { userId: data.user?.id };
}

export async function registerAndLogin(
  email: string,
  password: string
): Promise<{ userId?: string; error?: string }> {
  if (!supabase) return { error: "Supabase not configured" };
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message?.toLowerCase().includes("already registered")) {
      return { error: "already_exists" };
    }
    return { error: error.message };
  }
  // Cuando la confirmación de email está desactivada, signUp ya inicia la
  // sesión y devuelve data.session. En ese caso NO hace falta volver a loguear.
  if (data.session) {
    return { userId: data.user?.id };
  }
  // Fallback: login explícito si signUp no inició sesión automáticamente.
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) {
    // La cuenta existe pero no pudimos iniciar sesión (ej: confirmación de
    // email requerida o inicio por contraseña desactivado en Supabase).
    // Devolvemos el error real en lugar de continuar como si fuera anónimo.
    return { error: signInError.message };
  }
  return { userId: data.user?.id };
}

export async function saveUserProfile(profile: Record<string, any>) {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase
    .from("profiles")
    .upsert(profile, { onConflict: "id" });
  if (error) throw error;
}

export async function saveApplication(
  payload: Record<string, any>,
  files?: { devicePhoto?: File; signatureBlob?: Blob }
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");

  let devicePhotoUrl = payload.device_photo_url || null;
  let signatureUrl = payload.signature_url || null;

  if (files?.devicePhoto) {
    const ext = files.devicePhoto.name.split(".").pop() || "jpg";
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    devicePhotoUrl = await uploadFileToSupabase("applications", path, files.devicePhoto);
  }

  if (files?.signatureBlob) {
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
    signatureUrl = await uploadFileToSupabase("signatures", path, files.signatureBlob as File);
  }

  const record = {
    ...payload,
    device_photo_url: devicePhotoUrl,
    signature_url: signatureUrl,
  };

  // Usamos el RPC SECURITY DEFINER `submit_application` en lugar de un INSERT
  // directo: el formulario navega como rol "anon" y RLS bloquearía el INSERT
  // en recruits. El RPC se ejecuta como owner de la tabla y no pasa por RLS.
  const { data, error } = await supabase.rpc("submit_application", {
    p_data: record,
  });

  if (error) throw error;
  if (!data) {
    throw new Error("El RPC submit_application no devolvió un id de registro.");
  }
  return data as string;
}

export interface RegistrationStatus {
  status: string;
  accountCreatedAt: string | null;
  emailSentAt: string | null;
}

/**
 * Marca la cuenta de EmpowerLink como creada.
 *
 * A diferencia de antes, NO hay worker que lo haga por nosotros: lo llama el
 * navegador cuando el bridge del proxy confirma que registro.html cerro con
 * exito. El RPC es idempotente, asi que recargar la pagina y reenviar el
 * evento no duplica nada.
 *
 * @param id  id de la solicitud (el que devolvio submit_application)
 * @param emailSent  si el portal aviso que se envio el correo de confirmacion
 */
export async function markEmpowerlinkAccountCreated(
  id: string,
  emailSent: boolean
): Promise<{ accountCreatedAt: string | null; emailSentAt: string | null }> {
  if (!supabase) throw new Error("Supabase not configured");

  // Mismo motivo que el metodo de pago: si el proxy del candidato se cae justo
  // aqui, el panel se queda sin saber que la cuenta se creo, y el usuario ya
  // esta en la pantalla final. Es un update idempotente, asi que reintentar es
  // seguro.
  const data = await rpcIdempotente<any>("mark_empowerlink_account_created", {
    p_id: id,
    p_email_sent: emailSent,
  });

  const row = Array.isArray(data) ? data[0] : data;
  return {
    accountCreatedAt: row?.account_created_at ?? null,
    emailSentAt: row?.email_sent_at ?? null,
  };
}

/**
 * @deprecated El registro ya no lo crea un worker en segundo plano, asi que
 * no hay nada que sondear. Se mantiene porque el panel de recruiters puede
 * seguir leyendo el estado; el formulario de apply ya no lo usa.
 */
export async function getRegistrationStatus(id: string): Promise<RegistrationStatus | null> {
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase.rpc("get_empowerlink_registration_status", {
    p_id: id,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;
  return {
    status: String(row.registration_status || "pending"),
    accountCreatedAt: row.account_created_at || null,
    emailSentAt: row.email_sent_at || null,
  };
}

export function validateDeviceModel(model: string): "valid" | "invalid" | "unknown" {
  if (!model) return "unknown";
  const allowed = [
    "iPhone 12",
    "iPhone 13",
    "iPhone 14",
    "iPhone 15",
    "iPhone 15 Pro",
    "iPhone 15 Pro Max",
    "iPhone 16",
    "iPhone 16 Pro",
    "iPhone 16 Pro Max",
    "iPhone 17",
    "iPhone 17 Pro",
    "iPhone 17 Pro Max",
    "Samsung Galaxy S22",
    "Samsung Galaxy S23",
    "Samsung Galaxy S24",
    "Samsung Galaxy S25",
    "Google Pixel 6",
    "Google Pixel 7",
    "Google Pixel 8",
    "Google Pixel 9",
  ];
  const normalized = model.trim();
  if (allowed.some(m => normalized.toLowerCase().includes(m.toLowerCase()))) {
    return "valid";
  }
  return "invalid";
}

export function checkConnectionType(type: string): boolean {
  if (!type) return false;
  const normalized = type.toLowerCase();
  return normalized.includes("fibra") && normalized.includes("óptica");
}

export async function saveDigitalSignature(blob: Blob): Promise<string> {
  const file = new File([blob], `signature_${Date.now()}.png`, { type: "image/png" });
  const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`;
  return uploadFileToSupabase("signatures", path, file);
}

// ============================================================
// Metodo de pago (Binance ID)
// ------------------------------------------------------------
// El candidato escribe como `anon` (no crea cuenta en Supabase), asi que
// todo pasa por los RPC SECURITY DEFINER. El candado `locked` se aplica
// DENTRO del RPC: por mas que el navegador intente saltarselo, no puede.
//
// Ojo con los tres motivos de fallo, que la UI distingue:
//   - 'invalid_link' -> el link no trae id+token validos.
//   - 'locked'       -> ya tiene un metodo de pago bloqueado. NO es un error
//                       del usuario: hay que decirle "contacta a tu
//                       reclutador", no "algo fallo".
//   - excepcion      -> problema de red o de Supabase.
// ============================================================

// ============================================================
// Reintentos para lo que es fallo de red
// ------------------------------------------------------------
// Medido el 2026-09-27 en produccion: el POST de
// `upsert_payment_method_on_apply` fallo con `net::ERR_PROXY_CONNECTION_FAILED`
// -> `TypeError: Failed to fetch`, con los RPC de un par de segundos antes
// respondiendo 200. El origen es el proxy/tunel del navegador del candidato, no
// Supabase ni este codigo, y dura segundos. Como la postulacion YA esta
// guardada cuando se llama, ese fallo solo costaba el Binance ID.
//
// Dos reglas, y las dos importan:
//   1. Solo se reintenta lo que es de RED. Un error de datos (permisos, una
//      constraint, un RPC inexistente) no se arregla solo y reintentarlo solo
//      demora el aviso que el usuario ya tiene.
//   2. Solo en RPC idempotentes (upserts), para que un reintento no duplique
//      nada. Los de lectura no necesitan esto.
//
// El fallo de red se distingue por el mensaje, no por el tipo: supabase-js
// devuelve un `PostgresError` con `message: "TypeError: Failed to fetch"` cuando
// no hubo respuesta, y un error de Postgres con su propio texto cuando si la
// hubo. Un 5xx de Supabase (message "FetchError"/"Internal Server Error") tambien
// se reintenta: es pasajero y no lo produce el candidato.
const REINTENTOS_RED = 3;
const ESPERA_RED_MS = 700;

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function esFalloDeRed(error: unknown): boolean {
  const mensaje = String((error as { message?: string } | null)?.message ?? error ?? "").toLowerCase();
  return (
    mensaje.includes("failed to fetch") || // TypeError del navegador
    mensaje.includes("network") || // NetworkError de supabase-js
    mensaje.includes("load failed") ||
    mensaje.includes("proxy") || // ERR_PROXY_CONNECTION_FAILED
    mensaje.includes("timeout") ||
    mensaje.includes("aborted") ||
    mensaje.includes("server error") // 5xx de Supabase/PostgREST
  );
}

/**
 * Llama a un RPC de escritura reintentando SOLO los fallos de red.
 *
 * Lanza el ultimo error, igual que hacia `supabase.rpc` a secas, para que quien
 * llama no cambie su manejo de errores.
 */
async function rpcIdempotente<T>(
  fn: string,
  params: Record<string, unknown>
): Promise<T> {
  if (!supabase) throw new Error("Supabase not configured");

  let ultimoError: unknown = new Error(`${fn}: sin respuesta`);
  for (let intento = 1; intento <= REINTENTOS_RED; intento++) {
    const { data, error } = await supabase.rpc(fn, params);
    if (!error) return data as T;
    ultimoError = error;
    if (!esFalloDeRed(error) || intento === REINTENTOS_RED) break;
    // Espera creciente y corta: el proxy se levanta solo, y el candidato ya
    // esta viendo la pantalla final. 0,7s y 1,4s alcanzan para el caso real.
    await dormir(ESPERA_RED_MS * intento);
  }
  throw ultimoError;
}

export interface PaymentState {
  ok: boolean;
  reason?: "invalid_link" | "locked" | "not_found";
  recruit_id?: string;
  full_name?: string | null;
  status?: "pending" | "submitted" | "skipped";
  skipped?: boolean;
  locked?: boolean;
  method?: string;
  /** El ID enmascarado (`******* 3038`). El completo nunca sale del servidor. */
  binance_masked?: string | null;
  has_value?: boolean;
  updated_at?: string;
}

/**
 * Lee el estado del pago de un candidato para pintar la pantalla del portal.
 * Devuelve `{ ok: false, reason: 'invalid_link' }` si el link no es valido,
 * que es el unico caso en el que hay que frenar.
 */
export async function getPaymentMethod(
  recruitId: string,
  token: string
): Promise<PaymentState> {
  if (!supabase) return { ok: false, reason: "invalid_link" };

  const { data, error } = await supabase.rpc("get_payment_method", {
    p_recruit_id: recruitId,
    p_token: token,
  });

  if (error) throw error;
  return (data as PaymentState) ?? { ok: false, reason: "invalid_link" };
}

/**
 * Guarda (o actualiza) el Binance ID del candidato.
 *
 * Si la fila esta bloqueada el servidor responde `{ ok: false, reason:
 * 'locked' }` y NO escribe. Es el unico modo de editar: el reclutador
 * desbloquea desde el panel y el mismo link vuelve a servir.
 */
export async function submitPaymentMethod(
  recruitId: string,
  token: string,
  binanceId: string | null,
  opts?: { skipped?: boolean; fullName?: string; idNumber?: string; email?: string }
): Promise<PaymentState> {
  if (!supabase) return { ok: false, reason: "invalid_link" };

  const { data, error } = await supabase.rpc("submit_payment_method", {
    p_recruit_id: recruitId,
    p_token: token,
    p_binance_id: binanceId,
    p_skipped: opts?.skipped ?? false,
    p_source: "standalone",
    p_full_name: opts?.fullName || null,
    p_id_number: opts?.idNumber || null,
    p_email: opts?.email || null,
    p_ip: null,
    p_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
  });

  if (error) throw error;
  return (data as PaymentState) ?? { ok: false, reason: "invalid_link" };
}

/**
 * Crea/actualiza la fila de pago desde el paso 5 del formulario.
 *
 * No es "el candidato escribiendo en el portal" sino el alta inicial, asi que
 * va por su propio RPC: no necesita token (el id recien creado todavia no
 * tiene link que el reclutador haya repartido) y por eso tampoco lo consulta.
 */
export async function savePaymentMethodOnApply(payload: {
  recruitId: string;
  binanceId: string | null;
  skipped: boolean;
  fullName?: string;
  idNumber?: string;
  email?: string;
  recruiterId?: string | null;
}): Promise<{ ok: boolean; locked?: boolean }> {
  if (!supabase) return { ok: false };

  // `upsert` + reintentos solo ante fallo de red: un proxy que se cae un
  // segundo ya no le cuesta el Binance ID al candidato.
  const data = await rpcIdempotente<{ ok: boolean; locked?: boolean } | null>(
    "upsert_payment_method_on_apply",
    {
      p_recruit_id: payload.recruitId,
      p_binance_id: payload.binanceId,
      p_skipped: payload.skipped,
      p_source: "apply",
      p_full_name: payload.fullName || null,
      p_id_number: payload.idNumber || null,
      p_email: payload.email || null,
      p_recruiter: payload.recruiterId || null,
      p_ip: null,
      p_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
    }
  );

  return data ?? { ok: false };
}

export async function updateApplicationStatus(
  id: string,
  status: string,
  reason?: string
) {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase
    .from("recruits")
    .update({ status, rejection_reason: reason || null })
    .eq("id", id);
  if (error) throw error;
}
