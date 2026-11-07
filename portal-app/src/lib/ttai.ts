/**
 * ============================================================================
 * TTAI Partner Data API — Tier 2 contributors (solo API)
 * ============================================================================
 * Lee el roster y las horas de los colaboradores Tier 2 directamente de la
 * API de partners.trainthemai.com usando TTAI_API_KEY.
 *
 * Solo se usa para Tier 2: el "estado" se mapea del campo `status` de la API
 * (Registered, Mixed, Pending, Approved, Held, Rejected, Not matched) y el
 * login de hoy se detecta con `uploads > 0` o `daily[].submitted_hours > 0`
 * de la fecha de hoy (Caracas).
 * ============================================================================
 */

import { useCallback, useEffect, useState } from 'react';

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

export interface TTAIMember {
  nombre: string;
  email: string;
  /** Estado mapeado del campo `status` de la API de TTAI. */
  status: string;
  horas_hoy: number;
  uploads: number;
  tiene_login_hoy: boolean;
  horas_aprobadas: number;
  horas_pendientes: number;
  horas_rechazadas: number;
  calidad: number | null;
  ganado_usd: number;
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

async function fetchTTAI(email?: string): Promise<TTAIResponse> {
  const url = new URL(`${TTAI_BASE_URL}/api/v1/partner/contributors`);
  if (email) url.searchParams.set('email', email);

  const res = await fetch(url.toString(), {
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

export interface UseTTAIContributorsResult {
  filas: TTAIMember[];
  loading: boolean;
  error: string | null;
  updated: string | null;
  reload: () => Promise<void>;
}

/**
 * Hook: lee todos los colaboradores Tier 2 de la API de TTAI y expone
 * filas listas para renderizar en el panel, con el campo "Status" y
 * detección de login de hoy.
 */
export function useTTAIContributors(email?: string): UseTTAIContributorsResult {
  const [filas, setFilas] = useState<TTAIMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!TTAI_API_KEY) {
      setError('TTAI_API_KEY no configurada');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTTAI(email);
      setUpdated(data.updated);
      const hoy = claveCaracas();
      const out: TTAIMember[] = data.contributors.map((m) => {
        const filaHoy = data.daily.find((d) => d.date === hoy);
        const horasHoy = filaHoy?.submitted_hours ?? 0;
        const tieneLogin = tieneLoginHoy(m, data.daily);
        return {
          nombre: m.name,
          email: m.email,
          status: etiquetaStatus(m.status),
          horas_hoy: horasHoy,
          uploads: m.uploads,
          tiene_login_hoy: tieneLogin,
          horas_aprobadas: m.accepted_hours,
          horas_pendientes: m.pending_hours,
          horas_rechazadas: m.rejected_hours,
          calidad: m.quality,
          ganado_usd: m.earned_usd,
          cuenta_activa: m.account_status === 'active',
        };
      });
      setFilas(out);
    } catch (e: any) {
      setError(e?.message || 'Error al cargar colaboradores TTAI');
    } finally {
      setLoading(false);
    }
  }, [email]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { filas, loading, error, updated, reload };
}
