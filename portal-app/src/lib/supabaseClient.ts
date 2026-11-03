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
// RPC: Buscar reclutado por email
// ============================================================
export async function findRecruitByEmail(email: string): Promise<RecruitData | null> {
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('get_recruit_by_email', {
    p_email: email.toLowerCase().trim(),
  });

  if (error) {
    console.error('Error buscando por email:', error);
    return null;
  }

  const recruit = Array.isArray(data) ? (data[0] as RecruitData | undefined) : null;
  return recruit ?? null;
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
  referred_by: string | null;
  reclutador: string | null;
  created_at: string | null;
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
    return [];
  }

  return (data || []) as RecruitSinAprobar[];
}

// ============================================================
// RPC: Aprobar un referido (mover de sinaprobar a recruits)
// ============================================================
export async function aprobarReferido(id: string): Promise<boolean> {
  if (!supabase) return false;

  const { error } = await supabase.rpc('aprobar_referido', { p_id: id });
  if (error) {
    console.error('Error aprobando referido:', error);
    return false;
  }
  return true;
}

// ============================================================
// RPC: Rechazar un referido (borrar de sinaprobar)
// ============================================================
export async function rechazarReferido(id: string): Promise<boolean> {
  if (!supabase) return false;

  const { error } = await supabase.rpc('rechazar_referido', { p_id: id });
  if (error) {
    console.error('Error rechazando referido:', error);
    return false;
  }
  return true;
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
// Tier 2: agentes todavía sin aprobar (sección Global)
// ============================================================
export interface PendienteTier2 {
  id: string;
  equipo_tier2_id: string;
  nombre: string | null;
  whatsapp: string | null;
  fuente: string | null;
  email: string | null;
  estado: 'pendiente' | 'aprobado' | 'rechazado' | 'error';
  roster_status: string | null;
  minute_status: string | null;
  error: string | null;
  created_at: string;
  actualizado_at: string;
  aprobado_at: string | null;
  aprobado_por: string | null;
}

export async function fetchPendientesTier2(): Promise<PendienteTier2[]> {
  const { data, error } = await supabase.rpc('pendientes_tier2_list');
  if (error) {
    console.error('Error obteniendo pendientes Tier 2:', error);
    return [];
  }
  return (data || []) as PendienteTier2[];
}

export interface AprobarTier2Result {
  ok: boolean;
  stage?: string;
  reason?: string;
  error?: string;
  roster?: { ok: boolean; status: string; error?: string };
  minute?: { ok: boolean; status: string; error?: string };
  retryable?: boolean;
}

async function functionErrorDetail(error: any): Promise<string> {
  try {
    const ctx = error?.context;
    if (ctx && typeof ctx.json === 'function') {
      const body = await ctx.json();
      return body?.reason || body?.error || body?.message || JSON.stringify(body);
    }
    if (ctx && typeof ctx.text === 'function') return await ctx.text();
  } catch {
    // el cuerpo ya fue consumido o no es JSON
  }
  return error?.message || 'error desconocido';
}

export async function aprobarTier2(pendingId: string): Promise<AprobarTier2Result> {
  const { data, error } = await supabase.functions.invoke('tier2-approve', {
    body: { action: 'approve', pending_id: pendingId },
  });
  if (error) {
    const detail = await functionErrorDetail(error);
    console.error('Error aprobando Tier 2:', detail);
    return { ok: false, reason: detail, retryable: true };
  }
  return (data as AprobarTier2Result) ?? { ok: false, reason: 'sin_respuesta', retryable: true };
}

export async function rechazarTier2(pendingId: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('tier2-approve', {
    body: { action: 'reject', pending_id: pendingId },
  });
  if (error) {
    console.error('Error eliminando Tier 2:', await functionErrorDetail(error));
    return false;
  }
  return Boolean((data as { ok?: boolean })?.ok);
}
