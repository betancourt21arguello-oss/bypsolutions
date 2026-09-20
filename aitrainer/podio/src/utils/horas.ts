import { EquipoMember } from "../types";

/**
 * Parseo de horas: las columnas de horas en Supabase son TEXT ("8.2", "", null).
 */
export function parseHoras(valor: string | null | undefined): number {
  const n = parseFloat(valor || "0");
  return Number.isFinite(n) ? n : 0;
}

/**
 * Horas netas del mes corriente: a las horas_aprobadas acumuladas se les
 * resta prev_month cuando tiene un valor numérico mayor a 0.
 *   prev_month NULL / "" / "0"  →  devuelve las horas sin cambios.
 */
export function getNetHours(
  horas: number,
  prevMonth: string | null | undefined = null
): number {
  const prev = parseFloat(prevMonth || "0") || 0;
  return prev > 0 ? Math.max(0, horas - prev) : horas;
}

/**
 * HORAS DEL MES CORRIENTE de un miembro del equipo: `horas_aprobadas − prev_month`.
 *
 * Es el ÚNICO punto de verdad para el número de horas que se pinta en pantalla y
 * para el cálculo del salario. `horas_aprobadas` es ACUMULADA e incluye el mes
 * anterior (prev_month), por lo que mostrarla cruda infla el valor
 * (ej: 41.9h acumuladas con prev_month=18.33 → 23.57h del mes).
 *
 * Recibe la fila completa para que sea imposible olvidar `prev_month`.
 */
export function getHorasMes(
  member: Pick<EquipoMember, "horas_aprobadas" | "prev_month"> | null | undefined
): number {
  if (!member) return 0;
  return getNetHours(
    parseHoras(member.horas_aprobadas),
    member.prev_month
  );
}
