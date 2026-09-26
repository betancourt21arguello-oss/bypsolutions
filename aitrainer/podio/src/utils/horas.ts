import { EquipoMember, RachaInfo } from "../types";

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
 * HORAS A PAGAR del ciclo actual de un miembro.
 *
 * Fuente primaria: `daily_podio` vía get_podio_mes (RPC 20240101000051), que
 * expone `horas_mes = SUM(horas_del_dia)` de la tabla. Es la fuente correcta
 * porque el ciclo de pago arranca cuando arrancó daily_podio: lo anterior ya
 * se liquidó y `horas_aprobadas` (acumulado histórico) lo volvería a contar.
 * Ej. Wendy: 23.8h por daily_podio vs 44.6h del acumulado — se le deben 23.8.
 *
 * Respaldo: `horas_aprobadas − prev_month`, el método anterior. Se usa solo si
 * el miembro no tiene fila en get_podio_mes (nunca ha entrado al exportador).
 * Verificado en producción: 0 de 139 miembros tienen horas aprobadas sin fila
 * en daily_podio, así que el respaldo es puramente defensivo.
 *
 * Recibe la fila completa para que sea imposible olvidar el `racha` que trae
 * las horas de daily_podio ya resueltas y normalizadas.
 */
export function getHorasMes(
  member:
    | (Pick<EquipoMember, "horas_aprobadas" | "prev_month"> & {
        racha?: (RachaInfo & { horasMes?: number; mesConDatos?: boolean }) | null;
      })
    | null
    | undefined
): number {
  if (!member) return 0;
  // Si hay fila en get_podio_mes, sus horas mandan INCLUSO cuando son 0: un 0
  // real de daily_podio significa "este ciclo no produjo nada" y hay que pagar
  // 0, no caer al acumulado (que contaría lo ya pagado). El flag `mesConDatos`
  // es lo que distingue "tiene fila en 0" de "no tiene fila": con un simple
  // `> 0` no se podría diferenciar y se pagaría de más.
  if (member.racha && member.racha.mesConDatos) return member.racha.horasMes ?? 0;
  return getNetHours(
    parseHoras(member.horas_aprobadas),
    member.prev_month
  );
}
