/**
 * Cliente mínimo para Supabase (PostgREST) usado SOLO en el servidor.
 *
 * Variables de entorno requeridas:
 *   SUPABASE_URL                → https://<project-ref>.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY   → clave service_role (bypass RLS, nunca exponer al cliente)
 *   (fallback) SUPABASE_ANON_KEY → requiere policy de INSERT para anon (ver migración)
 */

import { missingColumnFromError, withoutColumns } from "@/lib/postgrest";

export const SUPABASE_TABLE = "formulario-aitrainer";

export interface AitrainerRow {
  // --- columnas que ya existen en la tabla ---
  id?: string;
  nombre?: string;
  whatsapp?: string;
  dispositivo?: string | null;
  disponibilidad_100h?: string | null;
  confirmo_venezuela?: boolean | null;
  confirmo_fibra?: boolean | null;
  confirmo_calidad?: boolean | null;
  confirmo_sin_caras?: boolean | null;
  confirmo_headmount?: boolean | null;
  fit_score?: number | null;
  created_at?: string | null;

  // --- columnas nuevas (ver supabase/migrations/*.sql) ---
  email?: string | null;
  id_number?: string | null;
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
  confirmo_compromiso_horas?: boolean | null;
  respuestas_quiz?: unknown | null;
  origen?: string;

  // --- experiencia de grabación / atribución / experimentos (paridad con el cliente) ---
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
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  fbclid?: string | null;
  fbc?: string | null;
  fbp?: string | null;
  landing_url?: string | null;
  experiments?: unknown | null;

  // --- gana-con-ia ---
  owner_name?: string | null;
  business_name?: string | null;
  rif?: string | null;
  address?: string | null;
  motivation?: string | null;
  situation?: string | null;
  sector?: string | null;
  activities?: string[] | null;
  worker_count?: number | null;
  hours_per_worker?: number | null;
  estimated_hours?: number | null;
  estimated_revenue?: number | null;
  has_volume?: boolean | null;
  guarantees_voluntary?: boolean | null;
  guarantees_authenticity?: boolean | null;
  qualified?: boolean | null;
  status?: string | null;
  fail_reason?: string | null;
  phone?: string | null;
  call_day?: string | null;
  call_window?: string | null;
  answers?: unknown | null;
  referrer?: string | null;
  claimed_by?: string | null;
  claimed_at?: string | null;
  disqualified?: boolean | null;
  disqualified_at?: string | null;
  disqualified_by?: string | null;
  disqualified_by_email?: string | null;
  disqualification_reason?: string | null;
}

export type SupabaseInsertResult =
  | { ok: true; id: string | null }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped: false; error: string; status?: number };

function getConfig(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    ""
  ).trim();
  if (!url || !key) return null;
  return { url: url.replace(/\/+$/, ""), key };
}

export function isSupabaseConfigured(): boolean {
  return getConfig() !== null;
}

/** Columnas rechazadas por el esquema remoto; se evitan en los siguientes envíos. */
const unsupportedColumns = new Set<string>();

/** Inserta una fila en `formulario-aitrainer`. Nunca lanza: devuelve un resultado tipado. */
export async function insertAitrainerLead(row: AitrainerRow): Promise<SupabaseInsertResult> {
  const cfg = getConfig();
  if (!cfg) {
    return {
      ok: false,
      skipped: true,
      reason: "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY no configuradas",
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
          Prefer: "return=representation",
        },
        body: JSON.stringify(body),
        cache: "no-store",
      });

      if (res.ok) {
        const data = (await res.json().catch(() => null)) as Array<{ id?: string }> | null;
        return { ok: true, id: data?.[0]?.id ?? null };
      }

      const detail = await res.text().catch(() => "");
      const missing = res.status === 400 ? missingColumnFromError(detail) : null;

      if (missing && !unsupportedColumns.has(missing) && missing !== "id") {
        unsupportedColumns.add(missing);
        continue;
      }

      return {
        ok: false,
        skipped: false,
        status: res.status,
        error: `Supabase ${res.status}: ${detail.slice(0, 500)}`,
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
