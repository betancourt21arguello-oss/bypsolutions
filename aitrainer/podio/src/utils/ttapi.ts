import type { EquipoMember, TtapiRejectedClip } from "../types";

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

async function ttGet(path: string, email?: string): Promise<unknown> {
  const key = apiKey();
  if (!key) throw new Error("Falta VITE_TTAI_API_KEY");
  const url = new URL(`${BASE_URL}${path}`);
  if (email) url.searchParams.set("email", email);
  const res = await fetch(url.toString(), {
    headers: headers(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`TTAI API ${path} ${res.status}`);
  return res.json();
}

/**
 * Trae los totales de contribuyentes del API de TTAI y devuelve un mapa
 * email (lowercase) -> {accepted, pending, rejected, total}.
 * Se llama una sola vez para todo el equipo (sin filtro de email) para no
 * disparar una petición por agente.
 */
export async function fetchTtapiContributorsMap(): Promise<
  Map<string, { accepted: number; pending: number; rejected: number }>
> {
  const map = new Map<
    string,
    { accepted: number; pending: number; rejected: number }
  >();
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
 * email (lowercase) -> {clips: TtapiRejectedClip[], feedback: string | null}.
 */
export async function fetchTtapiRejectedMap(): Promise<
  Map<
    string,
    { clips: TtapiRejectedClip[]; feedback_rejected: string | null }
  >
> {
  const map = new Map<
    string,
    { clips: TtapiRejectedClip[]; feedback_rejected: string | null }
  >();
  try {
    const data: any = await ttGet("/rejected-recordings");
    const recordings: any[] = data?.recordings ?? [];
    for (const r of recordings) {
      const email = String(r.email || "").trim().toLowerCase();
      if (!email) continue;
      const entry = map.get(email) || {
        clips: [],
        feedback_rejected: null,
      };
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
 * Adjunta los datos del API de TTAI a cada miembro Tier 2 del array `members`.
 * Los miembros sin email o que no aparecen en el API quedan con ttapi = null.
 * No modifica miembros Tier 1.
 */
export async function attachTtapiToMembers(
  members: EquipoMember[]
): Promise<EquipoMember[]> {
  const [contribMap, rejectedMap] = await Promise.all([
    fetchTtapiContributorsMap(),
    fetchTtapiRejectedMap(),
  ]);

  return members.map((m) => {
    if (m.tier !== 2) return m;
    const email = String(m.email || "").trim().toLowerCase();
    if (!email) return m;
    const c = contribMap.get(email);
    const r = rejectedMap.get(email);
    if (!c && !r) return m;
    const accepted = c?.accepted ?? 0;
    const pending = c?.pending ?? 0;
    const rejected = c?.rejected ?? 0;
    return {
      ...m,
      ttapi: {
        accepted_hours: accepted,
        pending_hours: pending,
        rejected_hours: rejected,
        total_hours: accepted + pending + rejected,
        rejected_clips: r?.clips ?? [],
        feedback_rejected: r?.feedback_rejected ?? null,
      },
    };
  });
}
