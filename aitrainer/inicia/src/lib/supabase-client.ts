/**
 * Cliente Supabase (PostgREST) para INSERTAR leads desde el navegador.
 *
 * A diferencia de supabase-server.ts (service_role, SOLO servidor), este módulo usa
 * la clave ANON (pública) porque este sitio se compila como export estático
 * (Cloudflare Pages, output: "export") y no puede ejecutar rutas API de Next.js.
 *
 * Variables de entorno (los NEXT_PUBLIC_* se inyectan en tiempo de build):
 *   NEXT_PUBLIC_SUPABASE_URL        → https://<project-ref>.supabase.co
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY   → clave anon/public (segura en el cliente)
 *
 * Requiere que la tabla tenga una policy de INSERT para el rol `anon`
 * (ver supabase/migrations/20260914000000_aitrainer_quiz_fields.sql).
 */

import { missingColumnFromError, withoutColumns } from "@/lib/postgrest";
import { duplicateFieldsFromError, type DuplicateField } from "@/lib/lead-errors";

export const SUPABASE_TABLE = "formulario-aitrainer";
export const HEADMOUNT_PROPIO_TABLE = "headmount_propio";

/**
 * Columnas que el PostgREST remoto rechazó por no existir (migración pendiente).
 * Se recuerdan durante la sesión para no repetir el 400 en cada envío.
 */
const unsupportedColumns = new Set<string>();

/** Renglón tal cual se guarda, con las columnas de public."formulario-aitrainer". */
export interface AitrainerClientRow {
  /** UUID generado en el navegador para poder encadenar CAPI sin SELECT (RLS). */
  id?: string;
  nombre?: string;
  whatsapp?: string;
  email?: string | null;
  id_number?: string | null;
  dispositivo?: string | null;
  confirmo_venezuela?: boolean | null;
  confirmo_fibra?: boolean | null;
  confirmo_calidad?: boolean | null;
  confirmo_sin_caras?: boolean | null;
  confirmo_headmount?: boolean | null;
  confirmo_compromiso_horas?: boolean | null;
  fit_score?: number | null;
  entrega_headmount?: string | null;
  horas_dia?: number | null;
  dias_semana?: string | null;
  dias_por_semana?: number | null;
  horas_mes?: number | null;
  tarifa_hora?: number | null;
  salario_estimado?: number | null;
  duracion_clip_min?: number | null;
  actividades?: unknown | null;
  plan_semanal?: unknown | null;
  respuestas_quiz?: unknown | null;
  // Detección pasiva en la plataforma de grabación (RPC check_minute_email).
  minute_account_found?: boolean | null;
  minute_account_source?: string | null;
  minute_checked_at?: string | null;
  // Experiencia en la plataforma de grabación (paso nuevo).
  experiencia_minute?: boolean | null;
  experiencia_verificada?: boolean | null;
  minute_email?: string | null;
  minute_code?: string | null;
  minute_code_match?: boolean | null;
  minute_check_status?: string | null;
  minute_minutos?: number | null;
  minute_videos?: number | null;
  minute_rechazados?: number | null;
  tier_evaluacion?: string | null;
  motivacion?: string | null;
  acepta_exclusividad?: boolean | null;
  // Atribución de ads.
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  fbclid?: string | null;
  fbc?: string | null;
  fbp?: string | null;
  referrer?: string | null;
  landing_url?: string | null;
  experiments?: unknown | null;
  origen?: string;
  created_at?: string;
}

export type SupabaseClientInsertResult =
  | { ok: true; id: string | null }
  | { ok: false; skipped: true; reason: string }
  | {
      ok: false;
      skipped: false;
      error: string;
      status?: number;
      conflict?: DuplicateField[];
    };

function getClientConfig(): { url: string; key: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

export function isSupabaseClientConfigured(): boolean {
  return getClientConfig() !== null;
}

export interface MinuteCheckResult {
  /** null = no se pudo comprobar; nunca se interpreta como "no existe". */
  found: boolean | null;
  source: string;
  checkedAt: string | null;
}

/**
 * Comprueba si el correo ya grabó en la plataforma usando el RPC
 * `check_minute_email` (SECURITY DEFINER sobre tablas internas de grabación).
 *
 * Nunca lanza: si la comprobación falla, el lead se guarda igual con
 * `found = null` y `source = "unknown"`.
 */
export async function checkMinuteEmailClient(email: string): Promise<MinuteCheckResult> {
  const cfg = getClientConfig();
  if (!cfg) return { found: null, source: "unknown", checkedAt: null };

  const endpoint = `${cfg.url}/rest/v1/rpc/check_minute_email`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_email: email.trim().toLowerCase() }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return { found: null, source: "unknown", checkedAt: null };

    const data = (await res.json().catch(() => null)) as
      | Array<{ found?: boolean | null; source?: string | null; checked_at?: string | null }>
      | null;
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return { found: null, source: "unknown", checkedAt: null };

    return {
      found: typeof row.found === "boolean" ? row.found : null,
      source: row.source ?? "unknown",
      checkedAt: row.checked_at ?? null,
    };
  } catch {
    return { found: null, source: "unknown", checkedAt: null };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resultado de la validación pasiva de experiencia en la plataforma de grabación.
 * `found` y `codeMatch` se interpretan juntos: si el RPC falla, el candidato
 * continúa como `tier2_pendiente` y el supervisor revisa manualmente.
 */
export interface MinuteExperienceCheck {
  found: boolean;
  codeMatch: boolean | null;
  minutes: number | null;
  sessions: number | null;
  videos: number | null;
  rejected: number | null;
  source: string;
  status: "verified" | "found_code_mismatch" | "not_found" | "error" | "not_attempted";
  checkedAt: string | null;
}

function statusForExperience(found: boolean, codeMatch: boolean | null): MinuteExperienceCheck["status"] {
  if (found && codeMatch === true) return "verified";
  if (found) return "found_code_mismatch";
  return "not_found";
}

/**
 * Valida correo + código de organización contra los datos ya scrapeados de
 * de grabación (RPC `check_minute_experience`). Nunca lanza.
 */
export async function checkMinuteExperienceClient(
  email: string,
  code: string,
): Promise<MinuteExperienceCheck> {
  const cfg = getClientConfig();
  if (!cfg) {
    return {
      found: false,
      codeMatch: null,
      minutes: null,
      sessions: null,
      videos: null,
      rejected: null,
      source: "none",
      status: "error",
      checkedAt: null,
    };
  }

  const endpoint = `${cfg.url}/rest/v1/rpc/check_minute_experience`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_email: email.trim().toLowerCase(),
        p_code: code.trim() || null,
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        found: false,
        codeMatch: null,
        minutes: null,
        sessions: null,
        videos: null,
        rejected: null,
        source: "none",
        status: "error",
        checkedAt: null,
      };
    }

    const data = (await res.json().catch(() => null)) as
      | Array<{
          found?: boolean | null;
          code_match?: boolean | null;
          minutes_total?: number | string | null;
          sessions_count?: number | null;
          videos_count?: number | null;
          rejected_count?: number | null;
          source?: string | null;
          checked_at?: string | null;
        }>
      | null;
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) {
      return {
        found: false,
        codeMatch: null,
        minutes: null,
        sessions: null,
        videos: null,
        rejected: null,
        source: "none",
        status: "error",
        checkedAt: null,
      };
    }

    const found = row.found === true;
    const codeMatch = typeof row.code_match === "boolean" ? row.code_match : null;
    const minutes =
      row.minutes_total === null || row.minutes_total === undefined
        ? null
        : Number(row.minutes_total);

    return {
      found,
      codeMatch,
      minutes: Number.isFinite(minutes as number) ? (minutes as number) : null,
      sessions: row.sessions_count ?? null,
      videos: row.videos_count ?? null,
      rejected: row.rejected_count ?? null,
      source: row.source ?? "none",
      status: statusForExperience(found, codeMatch),
      checkedAt: row.checked_at ?? null,
    };
  } catch {
    return {
      found: false,
      codeMatch: null,
      minutes: null,
      sessions: null,
      videos: null,
      rejected: null,
      source: "none",
      status: "error",
      checkedAt: null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export interface QuizDuplicateCheck {
  email: boolean;
  idNumber: boolean;
  whatsapp: boolean;
}

/**
 * Consulta si el correo, la cédula o el WhatsApp ya existen en el proceso.
 * El RPC `check_quiz_duplicates` es SECURITY DEFINER y solo devuelve booleanos,
 * así el rol anon no necesita SELECT sobre la tabla (que contiene PII).
 * Devuelve null si la comprobación no se pudo hacer; el INSERT sigue siendo la
 * última barrera (trigger + índice único).
 */
export async function checkQuizDuplicatesClient(input: {
  email: string;
  idNumber: string;
  whatsapp: string;
}): Promise<QuizDuplicateCheck | null> {
  const cfg = getClientConfig();
  if (!cfg) return null;

  const endpoint = `${cfg.url}/rest/v1/rpc/check_quiz_duplicates`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_email: input.email.trim().toLowerCase(),
        p_id_number: input.idNumber.trim().toUpperCase(),
        p_whatsapp: input.whatsapp.trim(),
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const data = (await res.json().catch(() => null)) as
      | Array<{
          email_taken?: boolean | null;
          id_number_taken?: boolean | null;
          whatsapp_taken?: boolean | null;
        }>
      | null;
    const row = Array.isArray(data) ? data[0] : null;
    if (!row) return null;

    return {
      email: row.email_taken === true,
      idNumber: row.id_number_taken === true,
      whatsapp: row.whatsapp_taken === true,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/** Inserta una fila en public."formulario-aitrainer" desde el navegador. Nunca lanza. */
export async function insertAitrainerLeadClient(
  row: AitrainerClientRow,
): Promise<SupabaseClientInsertResult> {
  const cfg = getClientConfig();
  if (!cfg) {
    return {
      ok: false,
      skipped: true,
      reason: "NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY no configuradas",
    };
  }

  const endpoint = `${cfg.url}/rest/v1/${encodeURIComponent(SUPABASE_TABLE)}`;

  try {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const body = withoutColumns(row, unsupportedColumns);
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          "Content-Type": "application/json",
          // La tabla solo tiene policy de INSERT para anon: `return=representation`
          // falla porque no hay SELECT. El id se genera en el navegador y se envía
          // en el body, así el caller puede encadenar la Conversions API.
          Prefer: "return=minimal",
        },
        body: JSON.stringify(body),
        cache: "no-store",
      });

      if (res.ok) return { ok: true, id: row.id ?? null };

      const detail = await res.text().catch(() => "");
      const missing = res.status === 400 ? missingColumnFromError(detail) : null;

      // El esquema remoto va por detrás de este bundle: reintenta sin la columna
      // desconocida para no perder el lead mientras se aplica la migración.
      if (missing && !unsupportedColumns.has(missing) && missing !== "id") {
        unsupportedColumns.add(missing);
        continue;
      }

      const conflict = duplicateFieldsFromError(detail);
      return {
        ok: false,
        skipped: false,
        status: res.status,
        error: `Supabase ${res.status}: ${detail.slice(0, 500)}`,
        ...(conflict.length ? { conflict } : {}),
      };
    }

    return {
      ok: false,
      skipped: false,
      error: "Supabase: demasiadas columnas desconocidas; no se pudo guardar el lead",
    };
  } catch (err) {
    return {
      ok: false,
      skipped: false,
      error: err instanceof Error ? err.message : "Error de red al contactar Supabase",
    };
  }
}

/** Fila para la tabla especial headmount_propio. */
export interface HeadmountPropioRow {
  cedula: string;
  whatsapp: string;
  nombre?: string | null;
}

/** Resultado de insercion en headmount_propio. */
export type HeadmountPropioInsertResult =
  | { ok: true; id: string | null }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped: false; error: string; status?: number };

/** Inserta una fila en public.headmount_propio desde el navegador. Nunca lanza. */
export async function insertHeadmountPropioRow(
  row: HeadmountPropioRow,
): Promise<HeadmountPropioInsertResult> {
  const cfg = getClientConfig();
  if (!cfg) {
    return {
      ok: false,
      skipped: true,
      reason: "NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY no configuradas",
    };
  }

  const endpoint = `${cfg.url}/rest/v1/${encodeURIComponent(HEADMOUNT_PROPIO_TABLE)}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(row),
      cache: "no-store",
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return {
        ok: false,
        skipped: false,
        status: res.status,
        error: `Supabase ${res.status}: ${detail.slice(0, 500)}`,
      };
    }

    const data = (await res.json().catch(() => null)) as Array<{ id?: string }> | null;
    return { ok: true, id: data?.[0]?.id ?? null };
  } catch (err) {
    return {
      ok: false,
      skipped: false,
      error: err instanceof Error ? err.message : "Error de red al contactar Supabase",
    };
  }
}