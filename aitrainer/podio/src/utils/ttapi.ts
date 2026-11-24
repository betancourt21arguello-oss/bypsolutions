import type { EquipoMember, TtapiRejectedClip } from "../types";
import { normalizarNombre } from "./racha";

const BASE_URL = "https://partners.trainthemai.com/api/v1/partner";

function apiKey(): string | null {
  if (typeof import.meta.env === "undefined") return null;
  const key = (import.meta.env as Record<string, string | undefined>)
    .VITE_TTAI_API_KEY;
  return key ?? null;
}

function headers(): HeadersInit {
  const key = apiKey();
  if (!key) return {};
  return { Authorization: `Bearer ${key}` };
}

async function ttGet(path: string, extra: Record<string, string> = {}): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new Error("Falta VITE_TTAI_API_KEY");
  const url = new URL(`${BASE_URL}${path}`);
  for (const [k, v] of Object.entries(extra)) {
    if (v) url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), {
    headers: headers(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`TTAI API ${path} ${res.status}`);
  return res.json();
}

export interface TtapiContributorTotals {
  accepted: number;
  pending: number;
  rejected: number;
}

export interface TtapiRejectedEntry {
  clips: TtapiRejectedClip[];
  feedback_rejected: string | null;
}

export interface TtapiDailySnapshot {
  date: string;
  email: string;
  approved_hours: number;
  submitted_hours: number;
  cumulative_uploaded_hours: number;
  cumulative_accepted_hours: number;
  residential_approved_hours: number | null;
  commercial_approved_hours: number | null;
  pending_hours: number;
  rejected_hours: number;
  uploads: number;
}

export interface TtapiWeekApproved {
  /** Horas aprobadas (delta) en la semana ISO en curso. */
  semanaEnCurso: number;
  /** Horas aprobadas (delta) en la semana ISO anterior. */
  semanaPasada: number;
}

/**
 * Trae los totales de contribuyentes del API de TTAI y devuelve un mapa
 * email (lowercase) -> {accepted, pending, rejected}.
 */
export async function fetchTtapiContributorsMap(): Promise<
  Map<string, TtapiContributorTotals>
> {
  const map = new Map<string, TtapiContributorTotals>();
  try {
    const data: any = await ttGet("/contributors");
    const contributors: any[] = data?.contributors ?? [];
    for (const c of contributors) {
      const email = String(c.email || "").trim().toLowerCase();
      if (!email) continue;
      map.set(email, {
        accepted: Number(c.accepted_hours ?? 0) || 0,
        pending: Number(c.pending_hours ?? 0) || 0,
        rejected: Number(c.rejected_hours ?? 0) || 0,
      });
    }
  } catch (e) {
    console.warn("[ttapi] contributors no disponible:", e);
  }
  return map;
}

/**
 * Trae los clips rechazados del API de TTAI y devuelve un mapa
 * email (lowercase) -> {clips, feedback_rejected}.
 */
export async function fetchTtapiRejectedMap(): Promise<
  Map<string, TtapiRejectedEntry>
> {
  const map = new Map<string, TtapiRejectedEntry>();
  try {
    const data: any = await ttGet("/rejected-recordings");
    const recordings: any[] = data?.recordings ?? [];
    for (const r of recordings) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      const entry = map.get(email) || { clips: [], feedback_rejected: null };
      entry.clips.push({
        recording_id: String(r.recording_id || ""),
        file_name: String(r.file_name || ""),
        duration_seconds:
          typeof r.duration_seconds === "number"
            ? r.duration_seconds
            : r.duration_seconds != null
            ? Number(r.duration_seconds)
            : null,
        duration_hours:
          typeof r.duration_hours === "number"
            ? r.duration_hours
            : r.duration_hours != null
            ? Number(r.duration_hours)
            : null,
        rejection_reason: r.rejection_reason ?? null,
        rejection_code: r.rejection_code ?? null,
        reviewed_at: r.reviewed_at ?? null,
      });
      if (r.rejection_reason && !entry.feedback_rejected) {
        entry.feedback_rejected = String(r.rejection_reason);
      }
      map.set(email, entry);
    }
  } catch (e) {
    console.warn("[ttapi] rejected-recordings no disponible:", e);
  }
  return map;
}

/**
 * Trae los snapshots diarios de un contribuyente (email).
 * Con `from`/`to` (YYYY-MM-DD) se limita el rango; sin ellos, los últimos 30 días
 * (historia completa cuando se indica email, según la documentación de TTAI).
 */
export async function fetchTtapiDailySnapshots(
  email: string,
  from?: string,
  to?: string
): Promise<TtapiDailySnapshot[]> {
  try {
    const data: any = await ttGet("/contributors/daily", {
      email,
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    return (data?.snapshots ?? []).map((s: any) => ({
      date: String(s.date || ""),
      email: String(s.email || ""),
      approved_hours: Number(s.approved_hours ?? 0) || 0,
      submitted_hours: Number(s.submitted_hours ?? 0) || 0,
      cumulative_uploaded_hours: Number(s.cumulative_uploaded_hours ?? 0) || 0,
      cumulative_accepted_hours: Number(s.cumulative_accepted_hours ?? 0) || 0,
      residential_approved_hours:
        s.residential_approved_hours != null
          ? Number(s.residential_approved_hours)
          : null,
      commercial_approved_hours:
        s.commercial_approved_hours != null
          ? Number(s.commercial_approved_hours)
          : null,
      pending_hours: Number(s.pending_hours ?? 0) || 0,
      rejected_hours: Number(s.rejected_hours ?? 0) || 0,
      uploads: Number(s.uploads ?? 0) || 0,
    }));
  } catch (e) {
    console.warn("[ttapi] daily no disponible:", e);
    return [];
  }
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/**
 * Clave de semana ISO (YYYY-Www), lunes=primer día.
 */
function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7; // lunes=1 … domingo=7
  d.setUTCDate(d.getUTCDate() + 4 - day); // jueves de esta semana
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function formatDateYMD(date: Date): string {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
    .toISOString()
    .slice(0, 10);
}

/**
 * Resume las horas aprobadas (delta) del contribuyente en la semana ISO en curso
 * y en la semana ISO anterior, a partir de sus snapshots diarios.
 */
export function summarizeWeeks(
  snapshots: TtapiDailySnapshot[]
): TtapiWeekApproved {
  const now = new Date();
  const currentKey = isoWeekKey(now);
  const prevKey = isoWeekKey(addDays(now, -7));
  let current = 0;
  let previous = 0;
  for (const s of snapshots) {
    if (!s.date) continue;
    const d = new Date(s.date + "T00:00:00Z");
    const key = isoWeekKey(d);
    if (key === currentKey) current += s.approved_hours;
    else if (key === prevKey) previous += s.approved_hours;
  }
  return { semanaEnCurso: current, semanaPasada: previous };
}

/**
 * Horas aprobadas (delta) de la semana en curso y la pasada para un email.
 * Pide snapshots de las últimas ~45 días para cubrir ambas semanas.
 */
export async function fetchTtapiWeekApproved(
  email: string
): Promise<TtapiWeekApproved> {
  const now = new Date();
  const from = formatDateYMD(addDays(now, -45));
  const to = formatDateYMD(now);
  const snaps = await fetchTtapiDailySnapshots(email, from, to);
  return summarizeWeeks(snaps);
}

/**
 * Adjunta los datos del API de TTAI a cada miembro Tier 2 del array `members`:
 * totales (accepted/pending/rejected), clips rechazados, feedback y las horas
 * aprobadas de la semana en curso y la pasada. No modifica miembros Tier 1.
 */
export async function attachTtapiToMembers(
  members: EquipoMember[]
): Promise<EquipoMember[]> {
  const [contribMap, rejectedMap] = await Promise.all([
    fetchTtapiContributorsMap(),
    fetchTtapiRejectedMap(),
  ]);

  // Recolectar todos los emails únicos de miembros Tier 2 (email principal +
  // emails[] adicionales para agregar varios correos TTAI a una misma ficha).
  const allEmails = new Set<string>();
  const memberEmails = new Map<string, string[]>(); // email clave -> lista de emails del miembro

  for (const m of members) {
    if (m.tier !== 2) continue;
    const emails: string[] = [];
    const primary = String(m.email || "").trim().toLowerCase();
    if (primary) {
      emails.push(primary);
      allEmails.add(primary);
    }
    for (const e of m.emails ?? []) {
      const ee = String(e).trim().toLowerCase();
      if (ee && !emails.includes(ee)) {
        emails.push(ee);
        allEmails.add(ee);
      }
    }
    if (emails.length > 0) {
      const clave = primary || normalizarNombre(m.nombre);
      memberEmails.set(clave, emails);
    }
  }

  const weeklyMap = new Map<string, TtapiWeekApproved>();
  await Promise.all(
    [...allEmails].map(async (email) => {
      weeklyMap.set(email, await fetchTtapiWeekApproved(email));
    })
  );

  return members.map((m) => {
    if (m.tier !== 2) return m;
    const emails = memberEmails.get(
      String(m.email || "").trim().toLowerCase() || normalizarNombre(m.nombre)
    );
    if (!emails || emails.length === 0) return m;

    // Agregar datos TTAI de todos los emails del miembro
    let accepted = 0;
    let pending = 0;
    let rejected = 0;
    const rejectedClips: TtapiRejectedClip[] = [];
    let feedbackRejected: string | null = null;
    let semanaEnCurso = 0;
    let semanaPasada = 0;

    for (const email of emails) {
      const c = contribMap.get(email);
      const r = rejectedMap.get(email);
      const w = weeklyMap.get(email);
      if (c) {
        accepted += c.accepted;
        pending += c.pending;
        rejected += c.rejected;
      }
      if (r) {
        rejectedClips.push(...r.clips);
        if (r.feedback_rejected && !feedbackRejected) {
          feedbackRejected = r.feedback_rejected;
        }
      }
      if (w) {
        semanaEnCurso += w.semanaEnCurso;
        semanaPasada += w.semanaPasada;
      }
    }

    if (accepted === 0 && pending === 0 && rejected === 0 && !rejectedClips.length && semanaEnCurso === 0 && semanaPasada === 0) {
      return m;
    }

    return {
      ...m,
      ttapi: {
        accepted_hours: accepted,
        pending_hours: pending,
        rejected_hours: rejected,
        total_hours: accepted + pending + rejected,
        semanaEnCurso,
        semanaPasada,
        rejected_clips: rejectedClips,
        feedback_rejected: feedbackRejected,
      },
    };
  });
}
