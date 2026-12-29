import { ACTIVITY_MAP, type ActivityDef } from "./activities";
import { payFor, rateFor } from "./tiers";

export interface PlanSlot {
  time: string; // "7:00 AM"
  end: string; // "7:25 AM"
  activityId: number;
  name: string;
  emoji: string;
  duration: number;
  block: number; // 1..4 bloque del día
}

export interface PlanDay {
  dayIndex: number; // 0=Dom .. 6=Sáb
  label: string; // "Lunes"
  short: string; // "Lun"
  slots: PlanSlot[];
  totalMinutes: number;
}

export interface WeekPlan {
  days: PlanDay[];
  weeklyMinutes: number;
  weeklyHours: number;
  monthlyHours: number;
  rate: number;
  rateLabel: string;
  salary: number;
  baseSalary: number;
  extraHours: number;
  extraRate: number;
  contingencyRate: number;
  slotsPerDay: number;
  avgDuration: number;
  truncated: boolean;
  suggestion: {
    targetHours: number;
    extraHours: number;
    targetRate: number;
    targetSalary: number;
  } | null;
  score: number;
}

export const DAY_LABELS: Record<number, { label: string; short: string }> = {
  0: { label: "Domingo", short: "Dom" },
  1: { label: "Lunes", short: "Lun" },
  2: { label: "Martes", short: "Mar" },
  3: { label: "Miércoles", short: "Mié" },
  4: { label: "Jueves", short: "Jue" },
  5: { label: "Viernes", short: "Vie" },
  6: { label: "Sábado", short: "Sáb" },
};

// Orden de visualización: lunes primero
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const BASE_HOURS = 100;
export const BASE_SALARY = 250;
export const EXTRA_HOURLY_RATE = 3.33;
export const CONTINGENCY_HOURLY_RATE = 2.0;
export const FULL_TIME_HOURS = 160;

/** Pago mensual estimado para el nivel de entrada (Operador). */
export function salaryForHours(monthlyHours: number): number {
  return payFor("operador", monthlyHours);
}

export function rateForHours(monthlyHours: number): number {
  return rateFor("operador", monthlyHours);
}

export function suggestionForHours(monthlyHours: number) {
  const next = [51, 81, 101].find((t) => t > monthlyHours);
  if (!next) return null;
  return {
    targetHours: next,
    extraHours: next - monthlyHours,
    targetRate: rateFor("operador", next),
    targetSalary: payFor("operador", next),
  };
}

export function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function formatTime(minsFromMidnight: number): string {
  let h = Math.floor(minsFromMidnight / 60) % 24;
  const m = Math.round(minsFromMidnight % 60);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${suffix}`;
}

function shuffled<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const START_HOUR = 7 * 60; // 7:00 AM
const SHORT_GAP = 5; // descanso corto entre clips
const LONG_BREAK = 30; // descanso largo cada 4 clips

export interface PlanInput {
  activityIds: number[];
  avgDuration: number; // minutos por clip
  dailyHours: number;
  days: number[]; // índices de día JS (0=Dom)
  /** Catálogo activo (API del rank). Si falta, se usa el catálogo local. */
  activities?: ActivityDef[];
}

export function generatePlan(input: PlanInput): WeekPlan {
  const { activityIds, avgDuration, dailyHours, days, activities } = input;
  // El catálogo puede venir del API del rank (IDs dinámicos), no solo del local.
  const activityMap: Record<number, ActivityDef> = activities?.length
    ? Object.fromEntries(activities.map((a) => [a.id, a]))
    : ACTIVITY_MAP;
  const validIds = activityIds.filter((id) => activityMap[id]);
  const fallbackIds = activities?.length
    ? activities.slice(0, 6).map((a) => a.id)
    : [8, 25, 50, 48, 18, 39];
  const safeIds = validIds.length > 0 ? validIds : fallbackIds;

  const rawSlots = Math.round((Math.max(1, dailyHours) * 60) / Math.max(1, avgDuration));
  const slotsPerDay = Math.min(32, Math.max(1, rawSlots));
  const truncated = rawSlots > 32;

  const orderedDays = WEEK_ORDER.filter((d) => days.includes(d));
  const dayList: PlanDay[] = [];

  for (const dayIndex of orderedDays) {
    const pool = shuffled(safeIds);
    const slots: PlanSlot[] = [];
    let cursor = START_HOUR;
    let prevId = -1;

    for (let i = 0; i < slotsPerDay; i++) {
      let candidate = pool[i % pool.length];
      if (safeIds.length > 1 && candidate === prevId) {
        candidate = pool[(i + 1) % pool.length];
      }
      prevId = candidate;
      const act = activityMap[candidate];
      if (!act) continue;
      const start = cursor;
      const end = cursor + avgDuration;
      slots.push({
        time: formatTime(start),
        end: formatTime(end),
        activityId: candidate,
        name: act.name,
        emoji: act.emoji,
        duration: avgDuration,
        block: Math.floor(i / 4) + 1,
      });
      cursor = end + (i % 4 === 3 ? LONG_BREAK : SHORT_GAP);
    }

    const totalMinutes = slots.reduce((acc, s) => acc + s.duration, 0);
    dayList.push({
      dayIndex,
      label: DAY_LABELS[dayIndex].label,
      short: DAY_LABELS[dayIndex].short,
      slots,
      totalMinutes,
    });
  }

  const weeklyMinutes = dayList.reduce((acc, d) => acc + d.totalMinutes, 0);
  const weeklyHours = weeklyMinutes / 60;
  // Compromiso real del usuario: horas diarias × días × semanas al mes
  const monthlyHours = Math.round(Math.max(1, dailyHours) * orderedDays.length * 4.33);
  const rate = rateForHours(monthlyHours);
  const salary = salaryForHours(monthlyHours);
  const rateLabel = `$${rate.toFixed(2)}/h · Operador`;

  const score = computeScore({
    dailyHours,
    daysCount: orderedDays.length,
    activityCount: safeIds.length,
    monthlyHours,
  });

  return {
    days: dayList,
    weeklyMinutes,
    weeklyHours: Math.round(weeklyHours * 10) / 10,
    monthlyHours,
    rate,
    rateLabel,
    salary,
    baseSalary: monthlyHours >= BASE_HOURS ? BASE_SALARY : 0,
    extraHours: Math.max(0, monthlyHours - BASE_HOURS),
    extraRate: EXTRA_HOURLY_RATE,
    contingencyRate: CONTINGENCY_HOURLY_RATE,
    slotsPerDay,
    avgDuration,
    truncated,
    suggestion: suggestionForHours(monthlyHours),
    score,
  };
}

function computeScore(input: {
  dailyHours: number;
  daysCount: number;
  activityCount: number;
  monthlyHours: number;
}): number {
  let score = 0;
  score += input.monthlyHours >= BASE_HOURS ? 30 : input.monthlyHours >= 80 ? 22 : input.monthlyHours >= 60 ? 14 : 6;
  score += input.dailyHours >= 4 ? 15 : input.dailyHours >= 3 ? 10 : 5;
  score += input.daysCount >= 6 ? 15 : input.daysCount >= 5 ? 12 : 8;
  score += input.activityCount >= 12 ? 25 : input.activityCount >= 8 ? 18 : input.activityCount >= 4 ? 12 : 6;
  // Los 15 restantes vienen de requisitos base ya validados (teléfono, país, fibra)
  return Math.min(100, score + 15);
}

export function scoreLabel(score: number): { label: string; emoji: string; tone: string } {
  if (score >= 85) return { label: "Perfil destacado", emoji: "🌟", tone: "text-sky-600" };
  if (score >= 70) return { label: "Perfil muy bueno", emoji: "✅", tone: "text-blue-600" };
  if (score >= 55) return { label: "Perfil aceptable", emoji: "👍", tone: "text-amber-600" };
  return { label: "Perfil básico", emoji: "🌱", tone: "text-slate-500" };
}
