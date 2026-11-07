/**
 * Periodos mensuales (mes calendario, hora Caracas UTC-4) para el selector de
 * horas del portal del supervisor.
 */
import { OFFSET_CARACAS_MIN } from './racha';

export interface Periodo {
  year: number;
  /** 1-12 */
  month: number;
}

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** Mes en curso según la hora de Caracas. */
export function periodoActual(now: Date = new Date()): Periodo {
  const caracas = new Date(now.getTime() + OFFSET_CARACAS_MIN * 60_000);
  return { year: caracas.getUTCFullYear(), month: caracas.getUTCMonth() + 1 };
}

export function esPeriodoActual(p: Periodo, now: Date = new Date()): boolean {
  const a = periodoActual(now);
  return a.year === p.year && a.month === p.month;
}

/** Mes actual + `n` meses anteriores, del más reciente al más antiguo. */
export function listaPeriodos(n = 12, now: Date = new Date()): Periodo[] {
  const a = periodoActual(now);
  const out: Periodo[] = [];
  for (let i = 0; i <= n; i++) {
    const idx = a.year * 12 + (a.month - 1) - i;
    out.push({ year: Math.floor(idx / 12), month: (idx % 12) + 1 });
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Primer día del mes y primer día del mes siguiente (YYYY-MM-DD, exclusivo). */
export function rangoPeriodo(p: Periodo): { desde: string; hasta: string } {
  const nextIdx = p.year * 12 + p.month; // month es 1-based → idx del siguiente
  const ny = Math.floor(nextIdx / 12);
  const nm = (nextIdx % 12) + 1;
  return { desde: `${p.year}-${pad(p.month)}-01`, hasta: `${ny}-${pad(nm)}-01` };
}

export function labelPeriodo(p: Periodo): string {
  return `${MESES[p.month - 1]} ${p.year}`;
}

export function clavePeriodo(p: Periodo): string {
  return `${p.year}-${pad(p.month)}`;
}

export function parseClavePeriodo(k: string): Periodo {
  const [y, m] = k.split('-').map(Number);
  return { year: y, month: m };
}
