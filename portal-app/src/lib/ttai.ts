/**
 * ============================================================================
 * TTAI Partner Data API — Tier 2 colaboradores del supervisor (solo API)
 * ============================================================================
 * Lee el roster y las horas de los colaboradores Tier 2 directamente de la
 * API de partners.trainthemai.com usando TTAI_API_KEY.
 *
 * Solo se usa para Tier 2: el "estado" se mapea del campo `status` de la API
 * (Registered, Mixed, Pending, Approved, Held, Rejected, Not matched) y el
 * login de hoy se detecta con `uploads > 0` o `daily[].submitted_hours > 0`
 * de la fecha de hoy (Caracas).
 *
 * El filtro por equipo del supervisor se hace cruzando los emails de
 * `equipo_tier2` (Supabase) con los datos de la API de TTAI.
 * ============================================================================
 */

import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

const TTAI_API_KEY =
  (import.meta.env.VITE_TTAI_API_KEY as string | undefined) || '';
const TTAI_BASE_URL =
  (import.meta.env.VITE_TTAI_BASE_URL as string | undefined) ||
  'https://partners.trainthemai.com';

export interface TTAIContributor {
  name: string;
  email: string;
  status: string;
  uploaded_hours: number;
  accepted_hours: number;
  pending_hours: number;
  rejected_hours: number;
  residential_accepted_hours: number | null;
  commercial_accepted_hours: number | null;
  quality: number | null;
  uploads: number;
  awaiting_measurement: boolean;
  earned_usd: number;
  account_status: string;
  block_reason: string | null;
  flagged_on: string | null;
}

export interface TTADailySnapshot {
  date: string;
  submitted_hours: number;
  approved_hours: number;
  residential_approved_hours: number | null;
  commercial_approved_hours: number | null;
  cumulative_uploaded_hours: number;
  cumulative_accepted_hours: number;
  pending_hours: number;
  rejected_hours: number;
  recording_contributors: number;
}

export interface TTAIResponse {
  ok: boolean;
  partner: string;
  updated: string;
  count: number;
  total: number;
  contributors: TTAIContributor[];
  daily: TTADailySnapshot[];
}

/** Un colaborador Tier 2 del equipo del supervisor, con datos de TTAI. */
export interface TTAIMember {
  nombre: string;
  email: string;
  /** uuid de la fila en equipo_tier2 (para credenciales Minute). */
  equipoTier2Id: string;
  /** Estado mapeado del campo `status` de la API de TTAI. */
  status: string;
  horas_hoy: number;
  uploads: number;
  tiene_login_hoy: boolean;
  horas_aprobadas: number;
  horas_pendientes: number;
  horas_rechazadas: number;
  calidad: number | null;
  cuenta_activa: boolean;
}

/** Clave de fecha en zona Caracas (YYYY-MM-DD). */
function claveCaracas(): string {
  return new Date().toLocaleDateString('sv-SE', {
    timeZone: 'America/Caracas',
  });
}

/** Estado de login de hoy: `uploads > 0` o submitted_hours > 0 en la fila de hoy. */
function tieneLoginHoy(m: TTAIContributor, daily: TTADailySnapshot[]): boolean {
  if (m.uploads > 0) return true;
  const hoy = claveCaracas();
  const fila = daily.find((d) => d.date === hoy);
  return Boolean(fila && fila.submitted_hours > 0);
}

/** Mapea el estado de la API al label mostrado en el chip "Status". */
function etiquetaStatus(status: string | null | undefined): string {
  if (!status) return 'Sin datos';
  const s = status.trim().toLowerCase();
  const map: Record<string, string> = {
    approved: 'Aprobado',
    mixed: 'Mixto',
    pending: 'Pendiente',
    held: 'Retenido',
    rejected: 'Rechazado',
    registered: 'Registrado',
    'not matched': 'No igualado',
  };
  return map[s] ?? status;
}

async function fetchTTAI(): Promise<TTAIResponse> {
  const res = await fetch(`${TTAI_BASE_URL}/api/v1/partner/contributors`, {
    headers: {
      Authorization: `Bearer ${TTAI_API_KEY}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`TTAI API ${res.status}: ${txt || res.statusText}`);
  }

  return (await res.json()) as TTAIResponse;
}

/** Emails del equipo_tier2 del supervisor que estén completos y aprobados. */
async function fetchEmailsEquipoTier2(
  recruiterId: string
): Promise<{ id: string; email: string; full_name: string | null }[]> {
  const { data, error } = await supabase
    .from('equipo_tier2')
    .select('id, email, full_name')
    .eq('recruiter_id', recruiterId)
    .eq('status', 'complete')
    .eq('aprobacion_status', 'aprobado');

  if (error) {
    console.warn('[ttai] no se pudo leer equipo_tier2:', error.message);
    return [];
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    email: r.email,
    full_name: r.full_name,
  }));
}

export interface UseTTAIEquipoTier2Result {
  filas: TTAIMember[];
  loading: boolean;
  error: string | null;
  updated: string | null;
  reload: () => Promise<void>;
}

/**
 * Hook: lee los colaboradores Tier 2 del equipo del supervisor desde
 * equipo_tier2 y cruza sus datos con la API de TTAI por email.
 */
export function useTTAIEquipoTier2(
  recruiterId?: string
): UseTTAIEquipoTier2Result {
  const [filas, setFilas] = useState<TTAIMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!recruiterId) {
      setFilas([]);
      setLoading(false);
      return;
    }
    if (!TTAI_API_KEY) {
      setError('TTAI_API_KEY no configurada');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [equipo, ttai] = await Promise.all([
        fetchEmailsEquipoTier2(recruiterId),
        fetchTTAI(),
      ]);
      setUpdated(ttai.updated);

      const porEmail = new Map<string, TTAIContributor>();
      for (const m of ttai.contributors) {
        porEmail.set(m.email.toLowerCase(), m);
      }

      const hoy = claveCaracas();
      const out: TTAIMember[] = equipo
        .filter((e) => e.email)
        .map((e) => {
          const ttai = porEmail.get(e.email.toLowerCase());
          const nombre = ttai?.name ?? e.full_name ?? e.email;
          const filasHoy = ttai?.daily;
          const filaHoy = filasHoy?.find((d) => d.date === hoy);
          const horasHoy = filaHoy?.submitted_hours ?? 0;
          const uploads = ttai?.uploads ?? 0;
          const tieneLogin =
            uploads > 0 || Boolean(filaHoy && filaHoy.submitted_hours > 0);

          return {
            nombre,
            email: e.email,
            equipoTier2Id: e.id,
            status: ttai ? etiquetaStatus(ttai.status) : 'Sin datos TTAI',
            horas_hoy: horasHoy,
            uploads,
            tiene_login_hoy: tieneLogin,
            horas_aprobadas: ttai?.accepted_hours ?? 0,
            horas_pendientes: ttai?.pending_hours ?? 0,
            horas_rechazadas: ttai?.rejected_hours ?? 0,
            calidad: ttai?.quality ?? null,
            cuenta_activa: ttai?.account_status === 'active',
          };
        });

      setFilas(out);
    } catch (e: any) {
      setError(e?.message || 'Error al cargar colaboradores Tier 2 TTAI');
    } finally {
      setLoading(false);
    }
  }, [recruiterId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { filas, loading, error, updated, reload };
}
