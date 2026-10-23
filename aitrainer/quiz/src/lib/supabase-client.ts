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