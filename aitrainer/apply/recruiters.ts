import type { SupabaseClient } from "@supabase/supabase-js";

export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
  alias?: string | null;
  Sup_URL?: string | null;
}

export interface Recruit {
  id: string;
  full_name: string;
}

/**
 * Resolve a recruiter from the ?reclutador= URL query param.
 *
 * Uses the SECURITY DEFINER RPC `get_recruiter_by_alias` because:
 *  1. The lookup happens BEFORE the candidate logs in (anon), and RLS on the
 *     `recruiters` table only allows authenticated users to read their own row.
 *  2. The `"Sup_URL"` column is mixed-case quoted; the RPC returns it with the
 *     correct case so the client doesn't have to reference it directly.
 */
export async function getRecruiterFromQuery(
  supabase: SupabaseClient | null
): Promise<Recruiter | null> {
  if (!supabase) return null;

  const params = new URLSearchParams(window.location.search);
  const reclutador = params.get("reclutador");
  if (!reclutador) return null;

  try {
    const { data, error } = await supabase.rpc("get_recruiter_by_alias", {
      p_alias: reclutador,
    });

    if (error) return null;

    const recruiter = Array.isArray(data) ? (data[0] as Recruiter | undefined) : null;
    return recruiter ?? null;
  } catch {
    return null;
  }
}

export async function getAllRecruiters(
  supabase: SupabaseClient | null
): Promise<Recruiter[]> {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("list_recruiters");

    if (error) return [];
    return (data as Recruiter[]) || [];
  } catch {
    return [];
  }
}

/**
 * Resolve a recruit (referrer) from the ?referido= URL query param.
 *
 * The param is a `recruits.id` UUID. Uses the SECURITY DEFINER RPC
 * `get_recruit_by_id` to read `id, full_name` as anon (RLS on `recruits`
 * would otherwise block anonymous reads).
 */
export async function getReferrerFromQuery(
  supabase: SupabaseClient | null
): Promise<Recruit | null> {
  if (!supabase) return null;

  const params = new URLSearchParams(window.location.search);
  const referido = params.get("referido");
  if (!referido) return null;

  const uuid = referido.match(
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
  );
  if (!uuid) return null;

  try {
    const { data, error } = await supabase.rpc("get_recruit_by_id", {
      p_id: referido,
    });

    if (error) return null;

    const recruit = Array.isArray(data) ? (data[0] as Recruit | undefined) : null;
    return recruit ?? null;
  } catch {
    return null;
  }
}

/**
 * Una postulacion guardada en `recruits`, tal y como la devuelve el RPC.
 *
 * Solo los campos que el paso 0 necesita para precargar. `Recruit` (arriba) es
 * la versión corta que usa el autocompletado de referido y no alcanza acá.
 */
export interface RecruitRecord {
  id: string;
  id_number: string | null;
  full_name: string | null;
  email: string | null;
  whatsapp: string | null;
  birth_date: string | null;
  address: string | null;
  estado: string | null;
  municipio: string | null;
  parroquia: string | null;
  zoom_office: string | null;
  business_name: string | null;
  referred_by: string | null;
  refer_id: string | null;
  recruiter_id: string | null;
  empowerlink_registration_status: string | null;
  empowerlink_registration_started_at: string | null;
  empowerlink_registration_attempts: number | null;
  empowerlink_registration_error: string | null;
  empowerlink_registration_org: string | null;
  empowerlink_account_created_at: string | null;
  empowerlink_email_sent_at: string | null;
}

/**
 * Paso 0: busca si la cedula ya tiene una postulacion guardada.
 *
 * Delega el criterio de comparacion en el servidor (RPC `get_recruit_by_cedula`,
 * migracion 00054) porque `id_number` esta sucio en produccion: conviven
 * '20077927', 'V-30995611', 'V25626947' y 'V 15022406' para el mismo numero, y
 * hay 20 cedulas con filas repetidas. El servidor compara solo digitos y, si hay
 * duplicados, devuelve la fila mejor informada.
 *
 * Por eso se manda `p_id_number` con el prefijo de nacionalidad pero la
 * comparacion real la ignora: `V-12345678`, `12345678` y `V 12345678` dan la
 * misma fila.
 *
 * NUNCA lanza. Si Supabase esta caido devuelve `null`, que el paso 0 trata
 * igual que "no encontrado" y sigue al paso de correo.
 */
export async function findRecruitByCedula(
  supabase: SupabaseClient | null,
  nacionalidad: "V" | "E",
  numero: string
): Promise<RecruitRecord | null> {
  if (!supabase) return null;

  const digitos = numero.replace(/\D/g, "");
  if (!digitos) return null;

  const { data, error } = await supabase.rpc("get_recruit_by_cedula", {
    p_id_number: `${nacionalidad}-${digitos}`,
  });

  if (error) {
    console.warn("get_recruit_by_cedula fallo:", error.message);
    return null;
  }

  const fila = Array.isArray(data) ? (data[0] as RecruitRecord | undefined) : null;
  return fila ?? null;
}

/**
 * Paso 0b: el correo ya esta atado a otra cedula, y si no, a quien.
 *
 * El RPC `check_email_cedula_binding` (migracion 00055) devuelve la fila
 * completa SOLO cuando la cedula tambien coincide. Cuando el correo pertenece
 * a otra cedula, las columnas de PII vienen en NULL y lo unico que se sabe es
 * que hay un conflicto.
 *
 * Esa asimetria es a proposito: permite cargarle los datos a quien esta
 * volviendo a su propio registro sin darle a nadie la fila de un tercero solo
 * por escribir un correo.
 *
 * `cedulaMatches` solo tiene sentido cuando `emailTaken` es `true`.
 */
export interface EmailBinding {
  emailTaken: boolean;
  cedulaMatches: boolean;
  storedIdNumber: string | null;
  /** La postulacion hallada, o null si el correo es de otra cedula. */
  recruit: RecruitRecord | null;
}

export async function checkEmailCedulaBinding(
  supabase: SupabaseClient | null,
  email: string,
  cedula: string
): Promise<EmailBinding> {
  const vacio: EmailBinding = {
    emailTaken: false,
    cedulaMatches: false,
    storedIdNumber: null,
    recruit: null,
  };
  if (!supabase) return vacio;

  const correo = email.trim().toLowerCase();
  if (!correo) return vacio;

  const { data, error } = await supabase.rpc("check_email_cedula_binding", {
    p_email: correo,
    p_cedula_digits: cedula.replace(/\D/g, ""),
  });

  if (error) {
    console.warn("check_email_cedula_binding fallo:", error.message);
    return vacio;
  }

  const fila = Array.isArray(data) ? data[0] : data;
  if (!fila) return vacio;

  const cedulaMatches = Boolean(fila.cedula_matches);
  // Si el servidor no devolvio id es que no era la misma persona. No se
  // intenta reconstruir la fila a mano: se respeta la decision del servidor.
  const recruit =
    cedulaMatches && fila.recruit_id
      ? {
          id: String(fila.recruit_id),
          id_number: fila.stored_id_number ?? null,
          full_name: fila.full_name ?? null,
          email: fila.recruit_email ?? null,
          whatsapp: fila.whatsapp ?? null,
          birth_date: fila.birth_date ?? null,
          address: fila.address ?? null,
          estado: fila.estado ?? null,
          municipio: fila.municipio ?? null,
          parroquia: fila.parroquia ?? null,
          zoom_office: fila.zoom_office ?? null,
          business_name: fila.business_name ?? null,
          referred_by: fila.referred_by ?? null,
          refer_id: fila.refer_id ?? null,
          recruiter_id: fila.recruiter_id ?? null,
          empowerlink_registration_status: fila.empowerlink_registration_status ?? null,
          empowerlink_registration_started_at:
            fila.empowerlink_registration_started_at ?? null,
          empowerlink_registration_attempts:
            fila.empowerlink_registration_attempts ?? null,
          empowerlink_registration_error: fila.empowerlink_registration_error ?? null,
          empowerlink_registration_org: fila.empowerlink_registration_org ?? null,
          empowerlink_account_created_at: fila.empowerlink_account_created_at ?? null,
          empowerlink_email_sent_at: fila.empowerlink_email_sent_at ?? null,
        }
      : null;

  return {
    emailTaken: Boolean(fila.email_taken),
    cedulaMatches,
    storedIdNumber: fila.stored_id_number ?? null,
    recruit,
  };
}

/**
 * Interactive autocomplete for the "Referido Por" field. Searches `recruits`
 * by `full_name` via the SECURITY DEFINER RPC `search_recruits` (anon-safe).
 */
export async function searchRecruits(
  supabase: SupabaseClient | null,
  query: string
): Promise<Recruit[]> {
  if (!supabase || !query.trim()) return [];

  try {
    const { data, error } = await supabase.rpc("search_recruits", {
      p_query: query.trim(),
    });

    if (error) return [];
    return (data as Recruit[]) || [];
  } catch {
    return [];
  }
}

/**
 * Lead del quiz "Entrena la IA" (tabla public."formulario-aitrainer"),
 * tal y como lo devuelve el RPC `get_quiz_lead_by_cedula`.
 */
export interface QuizLead {
  id: string;
  nombre: string | null;
  whatsapp: string | null;
  email: string | null;
  id_number: string | null;
  entrega_headmount: string | null;
  respuestas_quiz: unknown | null;
  created_at: string | null;
}

/**
 * Paso 0 (apply): valida si la cedula ya tiene un lead en el quiz,
 * para relacionar que es el mismo usuario. Usa el RPC SECURITY DEFINER
 * `get_quiz_lead_by_cedula` (migracion 20261022000000_headmount_propio)
 * porque RLS en `formulario-aitrainer` solo permite INSERT al rol anon.
 *
 * NUNCA lanza. Si Supabase esta caido devuelve null.
 */
export async function findQuizLeadByCedula(
  supabase: SupabaseClient | null,
  nacionalidad: "V" | "E",
  numero: string
): Promise<QuizLead | null> {
  if (!supabase) return null;

  const digitos = numero.replace(/\D/g, "");
  if (!digitos) return null;

  const { data, error } = await supabase.rpc("get_quiz_lead_by_cedula", {
    p_id_number: `${nacionalidad}-${digitos}`,
  });

  if (error) {
    console.warn("get_quiz_lead_by_cedula fallo:", error.message);
    return null;
  }

  const fila = Array.isArray(data) ? (data[0] as QuizLead | undefined) : null;
  return fila ?? null;
}