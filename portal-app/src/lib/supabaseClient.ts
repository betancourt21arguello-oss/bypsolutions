import { createClient } from '@supabase/supabase-js';

const FALLBACK_SUPABASE_URL = 'https://gqairkxdsezjodrlvsue.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdxYWlya3hkc2V6am9kcmx2c3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4OTcwOTEsImV4cCI6MjA5NzQ3MzA5MX0.UwQloCJ3-hcpGKLleADk5HDYfHJs3efEL6ItJfdPdsk';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || FALLBACK_SUPABASE_URL;
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  FALLBACK_SUPABASE_ANON_KEY;

export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey);

// Un solo cliente para toda la app. Crear otro con la misma storageKey
// dispara el warning "Multiple GoTrueClient instances".
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// ============================================================
// RPC: Buscar reclutado por cédula de identidad
// ============================================================
export async function findRecruitByCedula(
  nacionalidad: 'V' | 'E',
  cedula: string
): Promise<RecruitData | null> {
  if (!supabase) return null;

  const idNumber = nacionalidad + '-' + cedula;

  const { data, error } = await supabase.rpc('get_recruit_by_cedula', {
    p_id_number: idNumber,
  });

  if (error) {
    console.error('Error buscando por cédula:', error);
    return null;
  }

  const recruit = Array.isArray(data) ? (data[0] as RecruitData | undefined) : null;
  return recruit ?? null;
}

// ============================================================
// RPC: Comprobar si el correo ya esta registrado y con que cedula
// ------------------------------------------------------------
// get_recruit_by_email nunca se desplego. check_email_cedula_binding
// (migracion 00054) solo devuelve datos personales si la cedula coincide.
// ============================================================
export type EmailBinding =
  | { estado: 'libre' }
  | { estado: 'otra_cedula' }
  | { estado: 'propio'; recruit: RecruitData };

export async function checkEmailCedula(email: string, idNumber: string): Promise<EmailBinding> {
  const { data, error } = await supabase.rpc('check_email_cedula_binding', {
    p_email: email.toLowerCase().trim(),
    p_cedula_digits: idNumber,
  });
  if (error) throw new Error(error.message);

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.email_taken) return { estado: 'libre' };
  if (!row.cedula_matches || !row.recruit_id) return { estado: 'otra_cedula' };
  return {
    estado: 'propio',
    recruit: {
      ...row,
      id: row.recruit_id,
      email: row.recruit_email,
      id_number: row.stored_id_number,
    } as RecruitData,
  };
}

// ============================================================
// RPC: Crear reclutado inicial (solo cédula + email)
// ============================================================
export async function createRecruitInitial(payload: {
  nacionalidad: 'V' | 'E';
  cedula: string;
  email: string;
  recruiter_id?: string | null;
  referido?: string | null;
  reclutador?: string | null;
}): Promise<string | null> {
  if (!supabase) return null;

  const idNumber = payload.nacionalidad + '-' + payload.cedula;

  const { data, error } = await supabase.rpc('create_recruit_initial', {
    p_id_number: idNumber,
    p_email: payload.email.toLowerCase().trim(),
    p_recruiter_id: payload.recruiter_id,
    p_referido: payload.referido ?? null,
    p_reclutador: payload.reclutador ?? null,
  });

  if (error) {
    console.error('Error creando reclutado:', error);
    throw new Error(error.message);
  }

  return data as string;
}

// ============================================================
// RPC: Listar reclutados pendientes de aprobacion (recruits_sinaprobar)
// ============================================================
export interface RecruitSinAprobar {
  id: string;
  full_name: string | null;
  whatsapp: string | null;
  email: string | null;
  id_number?: string | null;
  referred_by: string | null;
  reclutador: string | null;
  created_at: string | null;
}

// Identidad de un referido pendiente. La cedula manda; si no viene (RPC
// antiguo), se usa el correo, luego el telefono. Los duplicados historicos
// solian compartir todos esos datos, asi que cualquiera de las llaves los
// agrupa.
function referralIdentity(r: RecruitSinAprobar): string {
  const digits = (value: string | null | undefined) =>
    (value || '').replace(/\D/g, '');
  const cedula = digits(r.id_number);
  if (cedula) return `c:${cedula}`;
  const email = (r.email || '').trim().toLowerCase();
  if (email) return `e:${email}`;
  const whatsapp = digits(r.whatsapp);
  if (whatsapp) return `w:${whatsapp}`;
  return `i:${r.id}`;
}

// Aunque la base ya no deberia devolver duplicados, la lista se deduplica en
// el cliente para que un registro viejo nunca pinte la misma fila dos veces.
export function dedupeReferidosPendientes(
  rows: RecruitSinAprobar[]
): RecruitSinAprobar[] {
  const seen = new Set<string>();
  const out: RecruitSinAprobar[] = [];
  for (const row of rows) {
    const key = referralIdentity(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

export async function fetchRecruitsSinAprobar(
  reclutador?: string | null
): Promise<RecruitSinAprobar[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('get_recruits_sinaprobar', {
    p_reclutador: reclutador ?? null,
  });

  if (error) {
    console.error('Error obteniendo reclutados pendientes:', error);
    throw new Error(error.message || 'No se pudieron cargar los referidos pendientes');
  }

  const all = dedupeReferidosPendientes((data || []) as RecruitSinAprobar[]);

  const expectedReclutador = reclutador?.trim() || null;
  if (!expectedReclutador) {
    // Nunca devolver todos los referidos pendientes cuando no se conoce el
    // reclutador (p. ej. alias nulo en la tabla de reclutadores). Devolver
    // vacía es más seguro que exponer referidos ajenos.
    return [];
  }

  const filtered = all.filter(
    (r) => r.reclutador?.trim().toLowerCase() === expectedReclutador.toLowerCase()
  );
  if (filtered.length !== all.length) {
    console.warn(
      `RPC devolvió ${all.length} referidos, solo ${filtered.length} pertenecen al reclutador ${expectedReclutador}. Se filtraron los extra.`
    );
  }
  return filtered;
}

export interface ReferralActionResult {
  ok: boolean;
  error?: string;
}

// ============================================================
// RPC: Aprobar un referido (mover de sinaprobar a recruits)
// ============================================================
export async function aprobarReferido(id: string): Promise<ReferralActionResult> {
  if (!supabase) return { ok: false, error: 'Supabase no esta configurado' };

  const { data, error } = await supabase.rpc('aprobar_referido', { p_id: id });
  if (error) {
    console.error('Error aprobando referido:', error);
    return { ok: false, error: error.message || 'Error al aprobar el referido' };
  }
  if (data === false) {
    return {
      ok: false,
      error: 'El referido ya no esta pendiente. Actualiza la lista e intenta de nuevo.',
    };
  }
  return { ok: true };
}

// ============================================================
// RPC: Rechazar un referido (borrar de sinaprobar)
// ============================================================
export async function rechazarReferido(id: string): Promise<ReferralActionResult> {
  if (!supabase) return { ok: false, error: 'Supabase no esta configurado' };

  const { data, error } = await supabase.rpc('rechazar_referido', { p_id: id });
  if (error) {
    console.error('Error rechazando referido:', error);
    return { ok: false, error: error.message || 'Error al rechazar el referido' };
  }
  if (data === false) {
    return {
      ok: false,
      error: 'El referido ya no esta pendiente. Actualiza la lista e intenta de nuevo.',
    };
  }
  return { ok: true };
}

// ============================================================
// RPC: Actualizar datos personales completos
// ============================================================
export async function updateRecruitPersonalData(
  recruitId: string,
  payload: RecruitPersonalData
): Promise<boolean> {
  if (!supabase) return false;

  const { error } = await supabase.rpc('update_recruit_personal_data', {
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
    p_business_name: payload.business_name,
    p_whatsapp: payload.whatsapp,
    p_referred_by: payload.referred_by,
    p_refer_id: payload.refer_id,
    p_device_brand: payload.device_brand,
    p_detected_device_model: payload.detected_device_model,
    p_device_platform: payload.device_platform,
    p_device_detection_source: payload.device_detection_source,
    p_device_verification: payload.device_verification,
    p_phone_model: payload.phone_model,
    p_ip_address: payload.ip_address,
    p_user_agent: payload.user_agent,
    p_empowerlink_consent_accepted: payload.empowerlink_consent_accepted,
    p_empowerlink_commitment_accepted: payload.empowerlink_commitment_accepted,
    p_empowerlink_consent_version: payload.empowerlink_consent_version,
  });

  if (error) {
    console.error('Error actualizando datos personales:', error);
    throw new Error(error.message);
  }

  return true;
}

// ============================================================
// RPC: Obtener estado de registro de EmpowerLink
// ============================================================
export async function getEmpowerlinkRegistrationStatus(
  recruitId: string
): Promise<EmpowerlinkStatus | null> {
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('get_empowerlink_registration_status', {
    p_id: recruitId,
  });

  if (error) {
    console.error('Error obteniendo estado EmpowerLink:', error);
    return null;
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return null;

  return {
    status: row.empowerlink_registration_status ?? 'not_requested',
    accountCreatedAt: row.empowerlink_account_created_at ?? null,
    emailSentAt: row.empowerlink_email_sent_at ?? null,
    registrationStartedAt: row.empowerlink_registration_started_at ?? null,
    registrationAttempts: row.empowerlink_registration_attempts ?? 0,
    registrationError: row.empowerlink_registration_error ?? null,
    registrationOrg: row.empowerlink_registration_org ?? null,
  };
}

export interface RecruitData {
  id: string;
  full_name: string | null;
  id_number: string | null;
  email: string | null;
  whatsapp: string | null;
  birth_date: string | null;
  address: string | null;
  estado: string | null;
  municipio: string | null;
  parroquia: string | null;
  zoom_office: string | null;
  environment_type: string | null;
  business_name: string | null;
  referred_by: string | null;
  refer_id: string | null;
  recruiter_id: string | null;
  device_brand: string | null;
  detected_device_model: string | null;
  device_platform: string | null;
  device_detection_source: string | null;
  device_verification: string | null;
  phone_model: string | null;
  ip_address: string | null;
  user_agent: string | null;
  empowerlink_consent_accepted: boolean | null;
  empowerlink_commitment_accepted: boolean | null;
  empowerlink_consent_version: string | null;
  empowerlink_registration_status: string | null;
  empowerlink_account_created_at: string | null;
  empowerlink_email_sent_at: string | null;
  empowerlink_registration_started_at: string | null;
  empowerlink_registration_attempts: number | null;
  empowerlink_registration_error: string | null;
  empowerlink_registration_org: string | null;
  created_at: string | null;
}

export interface RecruitPersonalData {
  full_name: string;
  birth_date: string;
  adult_confirmed: boolean;
  address: string;
  estado: string;
  municipio: string;
  parroquia: string;
  zoom_office: string;
  environment_type: 'domestic' | 'commercial';
  business_name: string | null;
  whatsapp: string;
  referred_by: string | null;
  refer_id: string | null;
  device_brand: string | null;
  detected_device_model: string | null;
  device_platform: string | null;
  device_detection_source: string | null;
  device_verification: string | null;
  phone_model: string | null;
  ip_address: string | null;
  user_agent: string | null;
  empowerlink_consent_accepted: boolean;
  empowerlink_commitment_accepted: boolean;
  empowerlink_consent_version: string;
}

export interface EmpowerlinkStatus {
  status: string;
  accountCreatedAt: string | null;
  emailSentAt: string | null;
  registrationStartedAt: string | null;
  registrationAttempts: number;
  registrationError: string | null;
  registrationOrg: string | null;
}

// ============================================================
// TTAI (old Tier 2): agentes todavía sin aprobar (sección Global)
// DB RPC/table names (pendientes_tier2_*, equipo_tier2) stay unchanged.
// ============================================================
export interface PendienteTtai {
  id: string;
  equipo_tier2_id: string;
  nombre: string | null;
  whatsapp: string | null;
  fuente: string | null;
  email: string | null;
  estado: 'pendiente' | 'procesando' | 'aprobado' | 'rechazado' | 'error';
  roster_status: string | null;
  minute_status: string | null;
  error: string | null;
  intentos: number;
  procesando_desde: string | null;
  created_at: string;
  actualizado_at: string;
  aprobado_at: string | null;
  aprobado_por: string | null;
}

export async function fetchPendientesTtai(): Promise<PendienteTtai[]> {
  const { data, error } = await supabase.rpc('pendientes_tier2_list');
  if (error) {
    console.error('Error obteniendo pendientes TTAI:', error);
    return [];
  }
  return (data || []) as PendienteTtai[];
}

export interface AprobarTtaiResult {
  ok: boolean;
  estado?: string;
  already?: boolean;
  reason?: string;
  error?: string;
}

export async function aprobarTtai(pendingId: string): Promise<AprobarTtaiResult> {
  const { data, error } = await supabase.rpc('tier2_solicitar_aprobacion', { p_id: pendingId });
  if (error) {
    console.error('Error encolando aprobación TTAI:', error.message || error);
    return { ok: false, reason: error.message || 'error_desconocido' };
  }
  return (data as AprobarTtaiResult) ?? { ok: false, reason: 'sin_respuesta' };
}

export async function rechazarTtai(pendingId: string): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await supabase.rpc('pendientes_tier2_eliminar', { p_id: pendingId });
  if (error) {
    console.error('Error eliminando TTAI:', error.message || error);
    return { ok: false, reason: error.message || 'error_desconocido' };
  }
  const payload = data as { ok?: boolean; error?: string; reason?: string } | null;
  if (payload?.ok === false) {
    return { ok: false, reason: payload.reason || payload.error || 'sin_respuesta' };
  }
  return { ok: true };
}

export interface ActualizarEstadoAgentesResult {
  success: boolean;
  total_actualizados: number;
  activados: number;
  inactivados: number;
  errores: string[];
}

export async function actualizarEstadoAgentes(): Promise<ActualizarEstadoAgentesResult> {
  if (!supabase) return { success: false, total_actualizados: 0, activados: 0, inactivados: 0, errores: ['Supabase no configurado'] };
  const { data, error } = await supabase.rpc('rpc_actualizar_estado_agentes');
  if (error) {
    console.error('Error actualizando estado de agentes:', error);
    return { success: false, total_actualizados: 0, activados: 0, inactivados: 0, errores: [error.message] };
  }
  return data as ActualizarEstadoAgentesResult;
}
