import { ACTIVITY_MAP } from "./activities";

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
  salary: number;
  slotsPerDay: number;
  avgDuration: number;
  truncated: boolean;
  suggestion: {
    targetHours: number;
    extraHours: number;
    targetRate: number;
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

export function rateForHours(monthlyHours: number): number {
  if (monthlyHours >= 160) return 2.8;
  if (monthlyHours >= 101) return 2.5;
  return 2.0;
}

export function suggestionForHours(monthlyHours: number) {
  if (monthlyHours < 101) {
    return { targetHours: 101, extraHours: 101 - monthlyHours, targetRate: 2.5 };
  }
  if (monthlyHours < 160) {
    return { targetHours: 160, extraHours: 160 - monthlyHours, targetRate: 2.8 };
  }
  return null;
}

/** Niveles de tarifa del proyecto */
export const RATE_TIERS = [
  {
    key: "base",
    label: "Nivel 1 · Inicial",
    range: "Hasta 100 h/mes",
    min: 0,
    max: 100,
    rate: 2.0,
    emoji: "🌱",
  },
  {
    key: "pro",
    label: "Nivel 2 · Activo",
    range: "101 – 159 h/mes",
    min: 101,
    max: 159,
    rate: 2.5,
    emoji: "🚀",
  },
  {
    key: "elite",
    label: "Nivel 3 · Élite",
    range: "160 h/mes o más",
    min: 160,
    max: Infinity,
    rate: 2.8,
    emoji: "👑",
  },
] as const;

export type RateTier = (typeof RATE_TIERS)[number];

export interface Earnings {
  monthlyHours: number;
  weeklyHours: number;
  rate: number;
  salary: number;
  tier: RateTier;
  tierIndex: number;
  /** % de avance hacia el siguiente nivel (0-100) */
  progressToNext: number;
  /** Info del salto de nivel más cercano */
  next: {
    targetHours: number;
    extraHours: number;
    extraHoursPerDay: number;
    targetRate: number;
    targetSalary: number;
    gain: number;
  } | null;
  /** Aún no alcanza el mínimo del proyecto (101 h) */
  belowMinimum: boolean;
}

/**
 * Calcula ingresos mensuales aplicando la tarifa por volumen.
 * La tarifa alcanzada aplica a TODAS las horas del mes.
 */
export function calcEarnings(dailyHours: number, daysPerWeek: number): Earnings {
  const safeDaily = Math.max(0, dailyHours);
  const safeDays = Math.max(0, daysPerWeek);
  const weeklyHours = Math.round(safeDaily * safeDays * 10) / 10;
  const monthlyHours = Math.round(safeDaily * safeDays * 4.33);

  const rate = rateForHours(monthlyHours);
  const salary = Math.round(rate * monthlyHours);

  const tierIndex = monthlyHours >= 160 ? 2 : monthlyHours >= 101 ? 1 : 0;
  const tier = RATE_TIERS[tierIndex];

  const sug = suggestionForHours(monthlyHours);
  const next = sug
    ? {
        targetHours: sug.targetHours,
        extraHours: sug.extraHours,
        extraHoursPerDay:
          safeDays > 0 ? Math.round((sug.extraHours / (safeDays * 4.33)) * 60) : 0,
        targetRate: sug.targetRate,
        targetSalary: Math.round(sug.targetRate * sug.targetHours),
        gain: Math.round(sug.targetRate * sug.targetHours) - salary,
      }
    : null;

  const floor = tierIndex === 0 ? 0 : tierIndex === 1 ? 101 : 160;
  const ceil = tierIndex === 0 ? 101 : tierIndex === 1 ? 160 : 200;
  const progressToNext = Math.min(
    100,
    Math.max(0, Math.round(((monthlyHours - floor) / (ceil - floor)) * 100)),
  );

  return {
    monthlyHours,
    weeklyHours,
    rate,
    salary,
    tier,
    tierIndex,
    progressToNext,
    next,
    belowMinimum: monthlyHours < 101,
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
}

export function generatePlan(input: PlanInput): WeekPlan {
  const { activityIds, avgDuration, dailyHours, days } = input;
  const validIds = activityIds.filter((id) => ACTIVITY_MAP[id]);
  const safeIds = validIds.length > 0 ? validIds : [8, 25, 50, 48, 18, 39];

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
      const act = ACTIVITY_MAP[candidate];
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
  const salary = Math.round(rate * monthlyHours * 100) / 100;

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
    salary,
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
  score += input.monthlyHours >= 101 ? 30 : input.monthlyHours >= 80 ? 22 : input.monthlyHours >= 60 ? 14 : 6;
  score += input.dailyHours >= 3 ? 15 : input.dailyHours >= 2 ? 10 : 5;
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
