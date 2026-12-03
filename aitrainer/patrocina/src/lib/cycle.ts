/**
 * Reglas del programa y calendario del ciclo operativo.
 *
 * Todas las fechas se calculan en hora de Venezuela (UTC−4, sin horario de verano),
 * sin importar desde dónde se visite la página: el cierre de ciclo es la medianoche
 * de Caracas del último día del mes.
 */

export const UNIT_PRICE = 200; // USD por iPhone 12
export const RATE = 0.3; // USD por hora validada
export const HOURS_MIN = 100;
export const HOURS_STD = 130;
export const HOURS_MAX = 160;
export const PAY_DAY = 10;
export const BUYBACK_LAST_DAY = 20; // la ventana de recompra va del día 1 al 20
export const MIN_STAY_MONTHS = 3;
export const MAX_UNITS = 50;

const VET_OFFSET_MS = -4 * 3_600_000;

/** Fecha "de calendario" (mediodía UTC) para formatear sin desfases de zona horaria. */
const calendarDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d, 12));

export function getCycle(now: Date = new Date()) {
  const vet = new Date(now.getTime() + VET_OFFSET_MS);
  const y = vet.getUTCFullYear();
  const m = vet.getUTCMonth();
  const day = vet.getUTCDate();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

  return {
    /** Día del mes en Venezuela */
    day,
    lastDay,
    /** Día de la semana del día 1 del mes (0 = domingo) */
    firstWeekday: new Date(Date.UTC(y, m, 1)).getUTCDay(),
    /** Días completos que quedan después de hoy para entrar en este ciclo */
    daysLeft: lastDay - day,
    today: calendarDate(y, m, day),
    cycleEnd: calendarDate(y, m, lastDay),
    /** Instante exacto del cierre: 00:00 (VET) del día 1 del mes siguiente */
    closeAt: Date.UTC(y, m + 1, 1) - VET_OFFSET_MS,
    /** El equipo empieza a sumar horas el día 1 del mes siguiente al pago */
    activation: calendarDate(y, m + 1, 1),
    productionEnd: calendarDate(y, m + 2, 0),
    /** Las horas de ese primer mes se pagan el día 10 del mes posterior */
    firstPayment: calendarDate(y, m + 2, PAY_DAY),
    /** Tras 3 meses completos en producción se habilita la recompra */
    buybackFrom: calendarDate(y, m + 1 + MIN_STAY_MONTHS, 1),
    /** Día 10 del mes siguiente (pago de las horas del mes en curso) */
    nextPayDay: calendarDate(y, m + 1, PAY_DAY),
  };
}

export type Cycle = ReturnType<typeof getCycle>;

const longFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('es', { month: 'long', timeZone: 'UTC' });
const monthShortFmt = new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' });

/** "1 de julio de 2026" */
export const dateLong = (d: Date) => longFmt.format(d);
/** "1 jul" */
export const dateShort = (d: Date) => shortFmt.format(d).replace(/\./g, '');
/** "julio" */
export const monthName = (d: Date) => monthFmt.format(d);
/** "jul" */
export const monthShort = (d: Date) => monthShortFmt.format(d).replace(/\./g, '');
/** "10 de julio" */
export const dayMonth = (d: Date) => `${d.getUTCDate()} de ${monthFmt.format(d)}`;

export function closeLabel(daysLeft: number) {
  if (daysLeft <= 0) return 'El ciclo cierra hoy';
  if (daysLeft === 1) return 'El ciclo cierra mañana';
  return `Cierre de ciclo en ${daysLeft} días`;
}
