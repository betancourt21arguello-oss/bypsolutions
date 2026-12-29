/**
 * Tabla de tarifas por nivel y horas aprobadas al mes.
 * La tarifa del tramo aplica a TODAS las horas del mes (no es escalonada).
 * Fuente única: landing, calculadora del paso 6 y plan de grabación.
 *
 * Celdas marcadas con "—" en la tabla comercial: se usa la tarifa del tramo anterior.
 */

export const LEVELS = ["academia", "operador", "pro", "elite"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABELS: Record<Level, string> = {
  academia: "🎓 Academia",
  operador: "⚡ Operador",
  pro: "🔥 Pro",
  elite: "💎 Elite",
};

/** Tramos de horas aprobadas al mes: 1–50, 51–80, 81–100, 101+. */
export const HOUR_BRACKETS = ["1–50 h", "51–80 h", "81–100 h", "101 h+"] as const;

const RATES: Record<Level, [number, number, number, number]> = {
  academia: [2, 2, 2, 2],
  operador: [2, 2, 2.5, 3.33],
  pro: [2, 2.5, 3, 3.5],
  elite: [3, 3.5, 3.5, 4],
};

export const WEEKS_PER_MONTH = 4.33;

function bracketIndex(hours: number): number {
  if (hours <= 50) return 0;
  if (hours <= 80) return 1;
  if (hours <= 100) return 2;
  return 3;
}

export function rateFor(level: Level, monthlyHours: number): number {
  return RATES[level][bracketIndex(Math.max(0, monthlyHours))];
}

export function payFor(level: Level, monthlyHours: number): number {
  const h = Math.max(0, monthlyHours);
  return Math.round(h * rateFor(level, h) * 100) / 100;
}

export function monthlyFromWeekly(weeklyHours: number): number {
  return Math.round(Math.max(0, weeklyHours) * WEEKS_PER_MONTH);
}

export function rateRow(level: Level): [number, number, number, number] {
  return RATES[level];
}
