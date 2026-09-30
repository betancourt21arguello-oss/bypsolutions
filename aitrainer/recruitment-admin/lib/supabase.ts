import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = HAS_SUPABASE
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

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

export async function signOut(): Promise<void> {
  if (!supabase) throw new Error("Supabase not configured");
  await supabase.auth.signOut();
}

export async function getUserRole(): Promise<{ role: string | null; error: any }> {
  if (!supabase) return { role: null, error: new Error("Supabase not configured") };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { role: null, error };
  const { data: profile, error: profileError } = await supabase
    .from("recruiters")
    .select("role")
    .eq("id", data.user.id)
    .single();
  if (profileError) return { role: null, error: profileError };
  return { role: profile?.role ?? null, error: null };
}

export async function fetchGlobalSettings(): Promise<{ data: any; error: any }> {
  if (!supabase) return { data: null, error: new Error("Supabase not configured") };
  return supabase.from("global_settings").select("*").eq("id", 1).single();
}

export async function updateGlobalSettings(totalSpots: number): Promise<{ error: any }> {
  if (!supabase) return { error: new Error("Supabase not configured") };
  const { error } = await supabase
    .from("global_settings")
    .update({ total_spots: totalSpots })
    .eq("id", 1);
  return { error };
}

export async function fetchRecruits(filters?: {
  recruiter_id?: string | null;
  status?: string;
  search?: string;
}): Promise<{ data: any[]; error: any }> {
  if (!supabase) return { data: [], error: new Error("Supabase not configured") };
  let query = supabase.from("recruits").select("*");
  if (filters?.recruiter_id !== undefined) {
    if (filters.recruiter_id === null) {
      query = query.is("recruiter_id", null);
    } else {
      query = query.eq("recruiter_id", filters.recruiter_id);
    }
  }
  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.search) {
    query = query.or(`full_name.ilike.%${filters.search}%,email.ilike.%${filters.search}%`);
  }
  const { data, error } = await query.order("created_at", { ascending: false });
  return { data: data ?? [], error };
}

export async function updateRecruit(
  id: string,
  updates: Record<string, any>
): Promise<{ error: any }> {
  if (!supabase) return { error: new Error("Supabase not configured") };
  const { error } = await supabase.from("recruits").update(updates).eq("id", id);
  return { error };
}

export async function assignRecruiterToRecruit(
  recruitId: string,
  recruiterId: string | null
): Promise<{ error: any }> {
  return updateRecruit(recruitId, { recruiter_id: recruiterId });
}

export async function fetchRecruiters(): Promise<{ data: any[]; error: any }> {
  if (!supabase) return { data: [], error: new Error("Supabase not configured") };
  const { data, error } = await supabase
    .from("recruiters")
    .select("id, full_name, email, team_capacity, role, created_at")
    .order("full_name", { ascending: true });
  return { data: data ?? [], error };
}

export async function createRecruiter(
  fullName: string,
  email: string,
  teamCapacity: number,
  role: string
): Promise<{ data: any; error: any }> {
  if (!supabase) return { data: null, error: new Error("Supabase not configured") };
  const id = crypto.randomUUID();
  const { data, error } = await supabase
    .from("recruiters")
    .insert({ id, full_name: fullName, email, team_capacity: teamCapacity, role })
    .select("*")
    .single();
  return { data, error };
}

export async function updateRecruiter(
  id: string,
  updates: Record<string, any>
): Promise<{ error: any }> {
  if (!supabase) return { error: new Error("Supabase not configured") };
  const { error } = await supabase.from("recruiters").update(updates).eq("id", id);
  return { error };
}

export async function deleteRecruiter(
  id: string
): Promise<{ error: any }> {
  if (!supabase) return { error: new Error("Supabase not configured") };
  const { error } = await supabase.from("recruiters").delete().eq("id", id);
  return { error };
}

export async function fetchAgents(filters?: {
  recruiter_id?: string;
  status?: string;
}): Promise<{ data: any[]; error: any }> {
  if (!supabase) return { data: [], error: new Error("Supabase not configured") };
  let query = supabase.from("agents").select("*");
  if (filters?.recruiter_id) {
    query = query.eq("recruiter_id", filters.recruiter_id);
  }
  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  const { data, error } = await query.order("created_at", { ascending: false });
  return { data: data ?? [], error };
}

export async function fetchMetrics(): Promise<{ data: any; error: any }> {
  if (!supabase) return { data: null, error: new Error("Supabase not configured") };
  const { data, error } = await supabase.rpc("get_public_metrics");
  return { data: data ?? null, error };
}

export async function approveRecruit(recruitId: string): Promise<{ agentId: string | null; error: any }> {
  if (!supabase) return { agentId: null, error: new Error("Supabase not configured") };
  const { data: recruit, error: recruitError } = await supabase
    .from("recruits")
    .select("id, full_name, email, phone_model, score_test, recruiter_id")
    .eq("id", recruitId)
    .single();
  if (recruitError || !recruit) return { agentId: null, error: recruitError };
  const agentId = crypto.randomUUID();
  const { data: agent, error: agentError } = await supabase
    .from("agents")
    .insert({
      id: agentId,
      recruit_id: recruit.id,
      recruiter_id: recruit.recruiter_id,
      status: "active",
      active_hours: 0,
      has_headmount: false,
    })
    .select("id")
    .single();
  if (agentError) return { agentId: null, error: agentError };
  await supabase.from("recruits").update({ status: "approved" }).eq("id", recruitId);
  return { agentId: agent?.id ?? agentId, error: null };
}

// ============================================================
// Metodo de pago (Binance ID) de los recruits
// ------------------------------------------------------------
// El panel corre con sesion (`authenticated`), asi que puede usar los RPC de
// administracion. `anon` NO tiene permiso para estos tres: si lo tuviera, el
// candidato podria desbloquearse solo desde el navegador y el candado de
// `submit_payment_method` no serviria de nada. Esa separacion la garantiza el
// `REVOKE ... FROM PUBLIC` de la migracion 00049.
// ============================================================

/**
 * Base publica del portal. El link se arma aqui, no en el formulario.
 *
 * La barra final es OBLIGATORIA a proposito: se sirve el mismo bundle en
 * `addpaymentmethod/index.html`, y Cloudflare normaliza esa ruta a
 * `/addpaymentmethod/` con un 308. Sin la barra, el navegador lo sigue y
 * funciona, pero hay clientes (algunos de WhatsApp, de API) que no lo hacen y
 * el candidato acaba viendo la landing. Con la barra no hay redireccion.
 */
export const PAYMENT_PORTAL_BASE =
  "https://bypsolutionsbpo.com/aitrainer/apply/addpaymentmethod/";

export interface PaymentMethodRow {
  recruit_id: string;
  full_name: string | null;
  id_number: string | null;
  email: string | null;
  method: string;
  binance_id: string | null;
  status: "pending" | "submitted" | "skipped";
  skipped: boolean;
  locked: boolean;
  locked_at: string | null;
  payment_token: string;
  payment_token_used_at: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

/**
 * Link listo para copiar y mandar por WhatsApp.
 *
 * El token NO lo puede leer el candidato: sale de la fila, que solo es
 * legible por un `authenticated`. Por eso el link se arma en el panel y no se
 * puede construir en el formulario (que corre como `anon`).
 */
export function paymentLinkFor(recruitId: string, token: string): string {
  return `${PAYMENT_PORTAL_BASE}?id=${encodeURIComponent(recruitId)}&t=${encodeURIComponent(token)}`;
}

export async function fetchPaymentMethods(
  onlyPending = false
): Promise<{ data: PaymentMethodRow[]; error: any }> {
  if (!supabase) {
    return { data: [], error: { message: "Supabase not configured" } };
  }
  const { data, error } = await supabase.rpc("list_payment_methods", {
    p_only_pending: onlyPending,
  });
  return { data: (data as PaymentMethodRow[]) || [], error };
}

/**
 * Bloquea o desbloquea el metodo de pago de un recruit.
 *
 * Desbloquear NO borra el Binance ID: solo abre la puerta para que el
 * candidato lo cambie por el mismo link. En cuanto vuelve a guardar, la fila
 * se recongela sola (ver el trigger de la migracion 00049).
 */
export async function setPaymentLock(
  recruitId: string,
  locked: boolean
): Promise<{ ok: boolean; error: any }> {
  if (!supabase) return { ok: false, error: { message: "Supabase not configured" } };
  const { data, error } = await supabase.rpc("set_payment_method_lock", {
    p_recruit_id: recruitId,
    p_locked: locked,
  });
  return { ok: Boolean(data?.ok), error };
}

/** Invalida el link ya enviado y devuelve el nuevo token. */
export async function rotatePaymentToken(
  recruitId: string
): Promise<{ ok: boolean; token?: string; error: any }> {
  if (!supabase) return { ok: false, error: { message: "Supabase not configured" } };
  const { data, error } = await supabase.rpc("rotate_payment_token", {
    p_recruit_id: recruitId,
  });
  return { ok: Boolean(data?.ok), token: data?.payment_token, error };
}

/**
 * Contrato de comodato firmado.
 *
 * Solo tiene las columnas que el panel muestra. `pdf_path` y `signature_path`
 * son rutas de un bucket PRIVADO: por eso el panel no arma una URL publica (no
 * la hay) sino una FIRMA temporal con `signedContractUrl()`, que es lo unico
 * que Supabase permite para leer un bucket privado.
 */
export interface HeadmountContractRow {
  recruit_id: string;
  full_name: string | null;
  id_number: string | null;
  email: string | null;
  document_version: string;
  document_sha256: string | null;
  signature_path: string | null;
  pdf_path: string | null;
  signed_at: string | null;
  ip_address: string | null;
  locked: boolean;
  created_at: string;
  updated_at: string;
}

/** Cuanto vive el enlace al PDF. Es una sesion de trabajo, no un archivo publico. */
const FIRMA_PDF_MINUTOS = 60;

/**
 * Lista los contratos firmados.
 *
 * `list_headmount_contracts` esta REVOCADO para `anon` (ver migracion 00058):
 * devolveria los contratos de todos los postulantes a cualquiera que adivine
 * el nombre del RPC. Solo el panel, con sesion, puede llamarlo.
 */
export async function fetchHeadmountContracts(
  onlyUnsigned = false
): Promise<{ data: HeadmountContractRow[]; error: any }> {
  if (!supabase) return { data: [], error: { message: "Supabase not configured" } };
  const { data, error } = await supabase.rpc("list_headmount_contracts", {
    p_only_unsigned: onlyUnsigned,
  });
  return { data: (data as HeadmountContractRow[]) || [], error };
}

/**
 * Enlace temporal al PDF firmado de un candidato.
 *
 * El bucket es privado (a diferencia de `signatures` y `applications`), asi
 * que no hay URL publica que copiar. `createSignedUrl` con una hora de vida es
 * lo justo para que el reclutador abra el documento y lo guarde, sin dejar una
 * direccion permanente de un contrato firmado circulando.
 */
export async function signedContractUrl(
  path: string | null
): Promise<{ url: string | null; error: any }> {
  if (!supabase) return { url: null, error: { message: "Supabase not configured" } };
  if (!path) return { url: null, error: null };
  const { data, error } = await supabase.storage
    .from("headmount_contracts")
    .createSignedUrl(path, FIRMA_PDF_MINUTOS * 60);
  return { url: data?.signedUrl ?? null, error };
}

/**
 * Enlace temporal a la firma suelta.
 *
 * Va aparte de la del PDF porque la firma se mira seguido (es la columna de la
 * tabla) y la imagen es mucho mas ligera que el PDF completo: con una sola
 * llamada se pinta toda la columna sin descargar documentos.
 */
export async function signedSignatureUrl(
  path: string | null
): Promise<{ url: string | null; error: any }> {
  if (!supabase) return { url: null, error: { message: "Supabase not configured" } };
  if (!path) return { url: null, error: null };
  const { data, error } = await supabase.storage
    .from("headmount_contracts")
    .createSignedUrl(path, FIRMA_PDF_MINUTOS * 60);
  return { url: data?.signedUrl ?? null, error };
}

export async function rejectRecruit(
  recruitId: string,
  reason?: string
): Promise<{ error: any }> {
  if (!supabase) return { error: new Error("Supabase not configured") };
  const { error } = await supabase
    .from("recruits")
    .update({ status: "rejected", rejection_reason: reason || null })
    .eq("id", recruitId);
  return { error };
}
