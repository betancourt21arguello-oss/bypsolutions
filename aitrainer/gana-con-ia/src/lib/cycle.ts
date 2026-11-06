export const MONTHS_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export type CycleInfo = {
  currentMonth: string;
  currentLastDay: number;
  payMonth: string;
  nextMonth: string;
  nextLastDay: number;
  nextPayMonth: string;
  daysToNextCycle: number;
  nextStartLabel: string;
};

/**
 * The program runs on a real monthly cycle:
 *  - Recording: day 1 to the last day of the month.
 *  - Payment of approved hours: between the 3rd and the 8th of the following month.
 * Everything here is derived from the actual calendar date; nothing is invented.
 */
export function getCycleInfo(now: Date = new Date()): CycleInfo {
  const year = now.getFullYear();
  const month = now.getMonth();

  const currentLastDay = new Date(year, month + 1, 0).getDate();
  const nextLastDay = new Date(year, month + 2, 0).getDate();
  const nextStart = new Date(year, month + 1, 1);
  const today = new Date(year, month, now.getDate());
  const daysToNextCycle = Math.max(
    1,
    Math.round((nextStart.getTime() - today.getTime()) / 86_400_000),
  );

  const nextMonth = MONTHS_ES[(month + 1) % 12];

  return {
    currentMonth: MONTHS_ES[month],
    currentLastDay,
    payMonth: nextMonth,
    nextMonth,
    nextLastDay,
    nextPayMonth: MONTHS_ES[(month + 2) % 12],
    daysToNextCycle,
    nextStartLabel: `1 de ${nextMonth}`,
  };
}
