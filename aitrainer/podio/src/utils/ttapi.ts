import type { EquipoMember, TtapiRejectedClip } from "../types";
import { normalizarNombre } from "./racha";

/**
 * Datos de Train Them AI leidos desde SUPABASE.
 *
 * El Podio ya NO llama la API de TTAI desde el navegador: la Edge Function
 * `tier2-partner` sincroniza el roster completo (`ttai_contributors`), los clips
 * rechazados (`ttai_rejected_recordings`) y los snapshots diarios
 * (`equipo_tier2_daily`) cada hora. Aqui solo se combinan esas tablas.
 */

export interface TtapiContributorTotals {
  accepted: number;
  pending: number;
  rejected: number;
}

export interface TtapiRejectedEntry {
  clips: TtapiRejectedClip[];
  feedback_rejected: string | null;
}

export interface TtapiWeekApproved {
  /** Horas aprobadas (delta) en la semana ISO en curso. */
  semanaEnCurso: number;
  /** Horas aprobadas (delta) en la semana ISO anterior. */
  semanaPasada: number;
}

/** Fila minima de equipo_tier2_daily que necesita el resumen semanal. */
export interface TtapiDailyApprovedRow {
  email?: string | null;
  fecha: string;
  horas_del_dia: number;
}

/**
 * Clave de semana ISO (YYYY-Www), lunes=primer dia.
 */
function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7; // lunes=1 ... domingo=7
  d.setUTCDate(d.getUTCDate() + 4 - day); // jueves de esta semana
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * Suma las horas aprobadas (delta) de `equipo_tier2_daily` de la semana ISO en
 * curso y la anterior, para un conjunto de emails (un agente puede agrupar
 * varios correos de TTAI en su misma ficha).
 */
export function summarizeWeeksFromDaily(
  rows: TtapiDailyApprovedRow[],
  emails: Set<string>
): TtapiWeekApproved {
  const now = new Date();
  const currentKey = isoWeekKey(now);
  const prevKey = isoWeekKey(new Date(now.getTime() - 7 * 86400000));
  let semanaEnCurso = 0;
  let semanaPasada = 0;
  // Un miembro puede agrupar varios correos. Si dos correos reportan las
  // mismas horas el mismo día, es una identidad espejo: se cuenta una vez.
  const diasVistos = new Set<string>();

  for (const r of rows) {
    const email = String(r.email || "").trim().toLowerCase();
    if (!email || !emails.has(email) || !r.fecha) continue;
    const fecha = r.fecha.slice(0, 10);
    const d = new Date(fecha + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) continue;
    const horas = Number(r.horas_del_dia) || 0;
    const firmaDia = `${fecha}|${horas}`;
    if (diasVistos.has(firmaDia)) continue;
    diasVistos.add(firmaDia);
    const key = isoWeekKey(d);
    if (key === currentKey) semanaEnCurso += horas;
    else if (key === prevKey) semanaPasada += horas;
  }

  return { semanaEnCurso, semanaPasada };
}

/**
 * Adjunta los datos de TTAI (ya en Supabase) a cada miembro Tier 2:
 * totales (accepted/pending/rejected), clips rechazados, feedback y las horas
 * aprobadas de la semana en curso y la pasada. No modifica miembros Tier 1.
 */
export function attachTtapiFromData(
  members: EquipoMember[],
  contributors: Map<string, TtapiContributorTotals>,
  rejected: Map<string, TtapiRejectedEntry>,
  dailyRows: TtapiDailyApprovedRow[]
): EquipoMember[] {
  // Recolectar todos los emails unicos de miembros Tier 2 (email principal +
  // emails[] adicionales para agregar varios correos TTAI a una misma ficha).
  // `emailsAsignados` garantiza que un correo aporte a UN solo miembro: si dos
  // fichas comparten un correo (fila duplicada o alias mal configurado), solo
  // la primera lo cuenta. Así una identidad Tier 2 nunca se suma dos veces.
  const memberEmails = new Map<string, string[]>();
  const emailsAsignados = new Set<string>();

  for (const m of members) {
    if (m.tier !== 2) continue;
    const emails: string[] = [];
    const primary = String(m.email || "").trim().toLowerCase();
    const candidatos = [primary, ...(m.emails ?? []).map((e) => String(e || "").trim().toLowerCase())];
    for (const ee of candidatos) {
      if (!ee || emails.includes(ee) || emailsAsignados.has(ee)) continue;
      emails.push(ee);
      emailsAsignados.add(ee);
    }
    if (emails.length > 0) {
      const clave = primary || normalizarNombre(m.nombre);
      memberEmails.set(clave, emails);
    }
  }

  return members.map((m) => {
    if (m.tier !== 2) return m;
    const emails = memberEmails.get(
      String(m.email || "").trim().toLowerCase() || normalizarNombre(m.nombre)
    );
    if (!emails || emails.length === 0) return m;

    let accepted = 0;
    let pending = 0;
    let rejectedTotal = 0;
    const rejectedClips: TtapiRejectedClip[] = [];
    let feedbackRejected: string | null = null;
    // Un miembro puede agrupar varios correos, pero si dos correos reportan
    // EXACTAMENTE el mismo trío accepted/pending/rejected son una identidad
    // espejo (mismo sync duplicado). Contarla dos veces inflaría el pago.
    const firmasVistas = new Set<string>();

    for (const email of emails) {
      const c = contributors.get(email);
      const r = rejected.get(email);
      if (c) {
        const firma = `${c.accepted}|${c.pending}|${c.rejected}`;
        const tieneHoras = c.accepted > 0 || c.pending > 0 || c.rejected > 0;
        if (!tieneHoras || !firmasVistas.has(firma)) {
          if (tieneHoras) firmasVistas.add(firma);
          accepted += c.accepted;
          pending += c.pending;
          rejectedTotal += c.rejected;
        }
      }
      if (r) {
        rejectedClips.push(...r.clips);
        if (r.feedback_rejected && !feedbackRejected) {
          feedbackRejected = r.feedback_rejected;
        }
      }
    }

    const weeks = summarizeWeeksFromDaily(dailyRows, new Set(emails));

    if (
      accepted === 0 &&
      pending === 0 &&
      rejectedTotal === 0 &&
      !rejectedClips.length &&
      weeks.semanaEnCurso === 0 &&
      weeks.semanaPasada === 0
    ) {
      return m;
    }

    return {
      ...m,
      ttapi: {
        accepted_hours: accepted,
        pending_hours: pending,
        rejected_hours: rejectedTotal,
        total_hours: accepted + pending + rejectedTotal,
        semanaEnCurso: weeks.semanaEnCurso,
        semanaPasada: weeks.semanaPasada,
        rejected_clips: rejectedClips,
        feedback_rejected: feedbackRejected,
      },
    };
  });
}
