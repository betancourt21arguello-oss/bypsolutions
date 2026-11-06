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

export const SUPABASE_TABLE = "formulario-aitrainer";
export const HEADMOUNT_PROPIO_TABLE = "headmount_propio";

/** Renglón tal cual se guarda, con las columnas de public."formulario-aitrainer". */
export interface AitrainerClientRow {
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
  // Detección pasiva de Minute (RPC check_minute_email).
  minute_account_found?: boolean | null;
  minute_account_source?: string | null;
  minute_checked_at?: string | null;
  origen?: string;
  created_at?: string;
}

export type SupabaseClientInsertResult =
  | { ok: true; id: string | null }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped: false; error: string; status?: number };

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
 * Comprueba si el correo ya grabó en Minute usando el RPC
 * `check_minute_email` (SECURITY DEFINER sobre minute_scrapper y minute_qa_*).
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