import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl as string, supabaseAnonKey as string)
  : null;

/**
 * Sube un archivo a un bucket.
 *
 * `upsert` esta en `false` POR DEFECTO, y es deliberado: `upsert: true` no es
 * "INSERT si no existe", Storage lo resuelve como
 * `INSERT ... ON CONFLICT (bucket_id, name) DO UPDATE`, y esa sentencia esta
 * sujeta a las politicas de RLS de la tabla COMPLETA. Con solo una politica de
 * INSERT -que es lo que tienen TODOS los buckets de este proyecto- el
 * `ON CONFLICT` no puede pasar y Storage responde:
 *
 *   400 "new row violates row-level security policy"
 *
 * Medido en produccion el 2026-09-30 sobre `headmount_contracts` (script
 * `scripts/_probe_headmount_upload.mjs`): sin `upsert` 200, con `upsert` 400.
 * El mecanismo esta reproducido en `scripts/_test_storage_upsert_rls.mjs`.
 *
 * Ojo con el "arreglo" de dar UPDATE/SELECT a `anon` para que el upsert pase:
 * abriria la lectura de los contratos firmados de todos los postulantes. Por
 * eso el arreglo es NO pedir upsert, y el bucket se queda cerrado.
 *
 * Para los dos casos de este proyecto, INSERT a pelo es ademas lo correcto:
 * los nombres llevan `Date.now()` + random, asi que no hay nada que pisar.
 */
export async function uploadFileToSupabase(
  bucket: string,
  path: string,
  file: File,
  opts: { upsert?: boolean } = {}
): Promise<string> {
  if (!supabase) throw new Error("Supabase not configured");
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    // Ver el comentario de arriba: por que NO se puede pedir upsert aqui.
    upsert: opts.upsert ?? false,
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

/**
 * Crea el recluta inicial en `recruits_sinaprobar` (pool privado del supervisor)
 * cuando hay `referido`, o en `recruits` (pool general) cuando no lo hay.
 *
 * Es el mismo RPC que usa `portal-app/` (migración 00068). Cuando `p_referido`
 * no es NULL, la fila cae en `recruits_sinaprobar` con estado 'pending' y el
 * reclutador vinculado, para que solo ese supervisor la apruebe o rechace.
 */
export async function createRecruitInitial(payload: {
  nacionalidad: "V" | "E";
  cedula: string;
  email: string;
  recruiter_id?: string | null;
  referido?: string | null;
  reclutador?: string | null;
}): Promise<string | null> {
  if (!supabase) return null;
  const idNumber = `${payload.nacionalidad}-${payload.cedula}`;
  const { data, error } = await supabase.rpc("create_recruit_initial", {
    p_id_number: idNumber,
    p_email: payload.email.toLowerCase().trim(),
    p_recruiter_id: payload.recruiter_id ?? null,
    p_referido: payload.referido ?? null,
    p_reclutador: payload.reclutador ?? null,
  });
  if (error) throw error;
  return data as string;
}

/**
 * Actualiza los datos personales de un recluta. Si el id esta en `recruits`
 * lo actualiza alla; si esta en `recruits_sinaprobar` (pendiente de aprobacion)
 * lo actualiza alla. Es el mismo RPC que usa `portal-app/` (migración 00069).
 */
export async function updateRecruitPersonalData(
  recruitId: string,
  payload: {
    full_name: string;
    birth_date: string;
    adult_confirmed: boolean;
    address: string;
    estado: string;
    municipio: string;
    parroquia: string;
    zoom_office: string;
    environment_type: "domestic" | "commercial";
    business_name?: string | null;
    whatsapp: string;
    referred_by?: string | null;
    refer_id?: string | null;
    device_brand?: string | null;
    detected_device_model?: string | null;
    device_platform?: string | null;
    device_detection_source?: string | null;
    device_verification?: string | null;
    phone_model?: string | null;
    ip_address?: string | null;
    user_agent?: string | null;
    empowerlink_consent_accepted?: boolean;
    empowerlink_commitment_accepted?: boolean;
  }
): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc("update_recruit_personal_data", {
    p_id: recruitId,
    p_full_name: payload.full_name,
    p_birth_date: payload.birth_date,
    p_adult_confirmed: payload.adult_confirmed,
    p_address: payload.address,
    p_estado: payload.estado,
    p_municipio: payload.municipio,
    p_parroquia: payload.parroquia,
    p_zoom_office: payload.zoom_office,
    p_environment_type: payload.environment_type,
    p_business_name: payload.business_name ?? null,
    p_whatsapp: payload.whatsapp,
    p_referred_by: payload.referred_by ?? null,
    p_refer_id: payload.refer_id ?? null,
    p_device_brand: payload.device_brand ?? null,
    p_detected_device_model: payload.detected_device_model ?? null,
    p_device_platform: payload.device_platform ?? null,
    p_device_detection_source: payload.device_detection_source ?? null,
    p_device_verification: payload.device_verification ?? null,
    p_phone_model: payload.phone_model ?? null,
    p_ip_address: payload.ip_address ?? null,
    p_user_agent: payload.user_agent ?? null,
    p_empowerlink_consent_accepted: payload.empowerlink_consent_accepted ?? false,
    p_empowerlink_commitment_accepted: payload.empowerlink_commitment_accepted ?? false,
    p_empowerlink_consent_version: "cookies-v4-a1",
  });
  if (error) throw error;
  return true;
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
 * Actualiza los campos de seguimiento del registro de EmpowerLink en `recruits`.
 *
 * Es un update directo (no RPC) porque las columnas de tracking no las toca
 * ningun RPC existente. Si RLS lo bloquea, la excepcion se propaga y quien llama
 * decide si es fatal o no. `mark_empowerlink_account_created` (el RPC) ya
 * escribe `empowerlink_account_created_at` y `empowerlink_email_sent_at`, así
 * que esta funcion solo rellena los campos de auditoria que el RPC no toca.
 *
 * Todos los parametros son opcionales: solo se envian los que se pasan.
 */
export async function updateEmpowerlinkRegistration(
  id: string,
  payload: {
    status?: string | null;
    org?: string | null;
    error?: string | null;
    attempts?: number | null;
    startedAt?: string | null;
    emailSentAt?: string | null;
    accountCreatedAt?: string | null;
  }
): Promise<boolean> {
  if (!supabase) return false;
  const updates: Record<string, any> = {};
  if (payload.status !== undefined) updates.empowerlink_registration_status = payload.status;
  if (payload.org !== undefined) updates.empowerlink_registration_org = payload.org;
  if (payload.error !== undefined) updates.empowerlink_registration_error = payload.error;
  if (payload.attempts !== undefined) updates.empowerlink_registration_attempts = payload.attempts;
  if (payload.startedAt !== undefined) updates.empowerlink_registration_started_at = payload.startedAt;
  if (payload.emailSentAt !== undefined) updates.empowerlink_email_sent_at = payload.emailSentAt;
  if (payload.accountCreatedAt !== undefined) updates.empowerlink_account_created_at = payload.accountCreatedAt;
  if (Object.keys(updates).length === 0) return true;
  const { error } = await supabase.from("recruits").update(updates).eq("id", id);
  if (error) throw error;
  return true;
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

// ============================================================
// Contrato de comodato del Headmount
// ------------------------------------------------------------
// El candidato firma DENTRO del formulario, justo despues de que
// `submit_application` le devuelve el id de su postulacion. Por eso aqui NO
// hay token como en el metodo de pago: el `recruit_id` se conoce porque se
// acaba de crear, y la garantia de que es el suyo la pone el servidor, que
// exige que la cedula que mandamos coincida con la de `recruits`.
//
// Ver migracion 00058.
// ============================================================

/** Rutas de los dos archivos ya subidos. */
export interface ContractFiles {
  signaturePath: string;
  pdfPath: string;
}

/**
 * Sube la firma y el PDF al bucket `headmount_contracts`.
 *
 * Se suben los DOS y no solo el PDF porque sirven para cosas distintas: el PDF
 * es lo que se archiva y lo que el reclutador reimprime; la firma suelta es lo
 * que se muestra de un vistazo en el panel, sin descargar un archivo para
 * poder ver si esa persona firmo.
 *
 * El sufijo aleatorio del nombre NO es decorativo: sin el, dos firmas del
 * mismo recruit tendrian la misma ruta y la segunda pisaria a la primera. Con
 * `upsert: true` eso ademas no fallaria, que es peor: creeriamos que se guardo
 * la nueva cuando en realidad se perdio la anterior.
 *
 * Los dos archivos se suben SIN `upsert` a proposito (ver `uploadFileToSupabase`):
 * con el nombre unico que ya lleva el sello, no hay nada que reemplazar, y
 * pedirlo devolvia un 400 por RLS que rompia la firma entera.
 */
export async function uploadContractFiles(args: {
  recruitId: string;
  /** La firma en bytes PNG. Es la misma que va incrustada en el PDF. */
  firmaPng: Uint8Array;
  pdfBytes: Uint8Array;
}): Promise<ContractFiles> {
  if (!supabase) throw new Error("Supabase not configured");

  const sello = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const base = `headmount_contracts/${args.recruitId}`;

  const firmaPath = `${base}/firma-${sello}.png`;
  const pdfPath = `${base}/contrato-${sello}.pdf`;

  await uploadFileToSupabase("headmount_contracts", firmaPath, toFile(args.firmaPng, "firma.png", "image/png"));
  await uploadFileToSupabase(
    "headmount_contracts",
    pdfPath,
    toFile(args.pdfBytes, "contrato.pdf", "application/pdf")
  );

  return { signaturePath: firmaPath, pdfPath: pdfPath };
}

/**
 * `File` es lo que espera `uploadFileToSupabase`, y no hay constructor comodo a
 * partir de bytes sueltos.
 *
 * El `ArrayBuffer` se pasa con `slice()` antes: pdf-lib puede devolver un
 * `Uint8Array` que es una VISTA sobre un buffer mas grande que el PDF, y si se
 * submiera entero, el archivo guardado tendria bytes de mas al final. Un PDF
 * con basura al final se sigue abriendo, pero deja de pesar lo que dice y no
 * vale la pena arriesgarlo.
 */
function toFile(bytes: Uint8Array, nombre: string, tipo: string): File {
  const limpio = bytes.slice().buffer as ArrayBuffer;
  return new File([limpio], nombre, { type: tipo });
}

/**
 * SHA-256 del texto del contrato, en hex.
 *
 * Se guarda junto a la firma para poder demostrar QUE documento se firmo, sin
 * tener que comparar el PDF entero. Si el texto del contrato cambia y el
 * hash guardado no, la diferencia se ve a simple vista en el panel.
 *
 * Devuelve `null` si la API no esta disponible (ver nota): es una mejora, no
 * un requisito, y bloquear la firma por no poder calcular un hash seria
 * exactamente lo contrario de lo que se busca.
 *
 * `crypto.subtle` solo existe en contexto seguro (HTTPS o localhost). La
 * pagina se sirve por HTTPS, asi que en produccion esta; el caso raro es
 * alguien probando por IP de la red local en http.
 */
export async function sha256Hex(texto: string): Promise<string | null> {
  const subtle = typeof crypto !== "undefined" ? crypto.subtle : undefined;
  if (!subtle) return null;
  try {
    const buf = await subtle.digest("SHA-256", new TextEncoder().encode(texto));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export interface SignContractPayload {
  recruitId: string;
  /** La cedula tal y como la mando el candidato: es la que se compara. */
  idNumber: string;
  signaturePath: string;
  pdfPath?: string | null;
  documentVersion: string;
  documentSha256?: string | null;
  fullName?: string;
  email?: string | null;
  ip?: string | null;
}

export interface SignContractResult {
  ok: boolean;
  reason?: "missing_signature" | "invalid_id" | "id_mismatch" | "unknown";
  signedAt?: string | null;
  documentVersion?: string | null;
}

/**
 * Registra la firma del contrato.
 *
 * Va por `rpcIdempotente` por el mismo motivo que el metodo de pago: el proxy
 * del navegador del candidato se cae unos segundos cada tanto (medido en
 * produccion el 2026-09-27) y, como la firma ya esta subida a Storage, un
 * reintento no puede duplicar nada.
 */
export async function signHeadmountContract(
  payload: SignContractPayload
): Promise<SignContractResult> {
  if (!supabase) return { ok: false, reason: "unknown" };

  const data = await rpcIdempotente<SignContractResult | null>(
    "sign_headmount_contract",
    {
      p_recruit_id: payload.recruitId,
      p_id_number: payload.idNumber,
      p_signature_path: payload.signaturePath,
      p_pdf_path: payload.pdfPath ?? null,
      p_document_version: payload.documentVersion,
      p_document_sha256: payload.documentSha256 ?? null,
      p_full_name: payload.fullName ?? null,
      p_email: payload.email ?? null,
      p_ip: payload.ip ?? null,
      p_agent: typeof navigator !== "undefined" ? navigator.userAgent : null,
    }
  );

  return data ?? { ok: false, reason: "unknown" };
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

// ============================================================================
// Minute Tier 1 (apply): creacion de cuenta en segundo plano
// ============================================================================

const MINUTE_FUNCTION_URL =
  import.meta.env.VITE_SUPABASE_URL &&
  `${import.meta.env.VITE_SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/tier1-minute`;

export interface MinutePendingResult {
  ok: boolean;
  status?: string;
  email?: string;
  password?: string;
  error?: string;
  retryable?: boolean;
}

/**
 * Inserta una fila pendiente en `minute_pending_tier1` para que el edge
 * function `tier1-minute` cree la cuenta de Minute en segundo plano.
 * Se llama justo despues de verificar el correo (paso 1), antes de que exista
 * el recruit. Devuelve el token que se usara para asociar las credenciales
 * al recruit cuando se cree.
 */
export async function createMinutePending(email: string): Promise<{ ok: boolean; token?: string; error?: string }> {
  if (!supabase) return { ok: false, error: "Supabase no configurado" };

  const token = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const { error } = await supabase.from("minute_pending_tier1").insert({
    email: email.toLowerCase().trim(),
    token,
    minute_status: "pending",
  });

  if (error) {
    console.error("createMinutePending failed:", error);
    return { ok: false, error: error.message };
  }

  return { ok: true, token };
}

/**
 * Llama al edge function `tier1-minute` (action "create") para crear la
 * cuenta de Minute en segundo plano. No bloquea al candidato.
 */
export async function invokeTier1Minute(
  email: string,
  token: string
): Promise<MinutePendingResult> {
  if (!MINUTE_FUNCTION_URL) {
    return { ok: false, error: "URL de tier1-minute no configurada" };
  }

  try {
    const res = await fetch(MINUTE_FUNCTION_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", email, token }),
    });

    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }

    if (!res.ok) {
      return { ok: false, error: data?.error || `HTTP ${res.status}`, retryable: res.status === 0 || res.status >= 500 };
    }

    return {
      ok: data.ok ?? false,
      status: data.status,
      email: data.email,
      password: data.password,
      error: data.error,
      retryable: data.retryable ?? false,
    };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "error de red",
      retryable: true,
    };
  }
}

/**
 * Asocia las credenciales de Minute pendientes (token) con el recruit recién
 * creado. Se llama despues de submit_application.
 */
export async function associateMinute(
  token: string,
  recruitId: string
): Promise<{ ok: boolean; minuteStatus?: string; error?: string }> {
  if (!supabase) return { ok: false, error: "Supabase no configurado" };

  const { data, error } = await supabase.rpc("tier1_asociar_minute", {
    p_token: token,
    p_recruit_id: recruitId,
  });

  if (error) {
    console.error("tier1_asociar_minute failed:", error);
    return { ok: false, error: error.message };
  }

  return {
    ok: (data as any)?.ok ?? false,
    minuteStatus: (data as any)?.minute_status,
  };
}

/**
 * Lee las credenciales de Minute de un recluta Tier 1. Solo supervisores /
 * admins pueden leerlas (el RPC valida el rol).
 */
export interface MinuteCredentials {
  ok: boolean;
  email?: string | null;
  password?: string | null;
  reason?: string;
}

export async function getMinuteCredentials(
  recruitId: string
): Promise<MinuteCredentials> {
  if (!supabase) return { ok: false, reason: "Supabase no configurado" };

  const { data, error } = await supabase.rpc("tier1_minute_credentials", {
    p_recruit_id: recruitId,
  });

  if (error) {
    console.error("tier1_minute_credentials failed:", error);
    return { ok: false, reason: error.message };
  }

  return (data as MinuteCredentials) ?? { ok: false, reason: "sin_respuesta" };
}
