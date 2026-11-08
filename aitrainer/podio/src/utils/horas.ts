import type { EquipoMember, RachaInfo } from "../types";

/**
 * Parseo de horas: las columnas de horas en Supabase son TEXT ("8.2", "", null).
 */
export function parseHoras(valor: string | null | undefined): number {
  const limpio = String(valor ?? "")
    .trim()
    .replace(/\s/g, "")
    .replace(",", ".");
  const n = parseFloat(limpio || "0");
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
 * expone `horas_mes = SUM(horas_del_dia)`. Es la base del PAGO porque es la
 * misma que usa la planilla (scripts/export_planilla_pago.mjs) y el total de
 * producción que reporta EmpowerLink. Las horas aprobadas del mes se muestran
 * por separado (`horasMesAprobadas`) para el desglose, pero NO se usan para
 * pagar: la serie de aprobadas está fechada por día de aprobación y al inicio
 * de mes arrastra trabajo del mes anterior (Dennych: 17.6h aprobadas el 01/11
 * por trabajo del 31/10), inflando el mes corriente.
 *
 * Respaldo: `horas_aprobadas − prev_month`, el método anterior. Se usa solo si
 * el miembro no tiene fila en get_podio_mes (nunca ha entrado al exportador).
 * Verificado en producción: 0 de 139 miembros tienen horas aprobadas sin fila
 * en daily_podio, así que el respaldo es puramente defensivo.
 *
 * Recibe la fila completa para que sea imposible olvidar el `racha` que trae
 * las horas de daily_podio ya resueltas y normalizadas.
 *
 * TIER 2
 * ------
 * Cuando la persona tambien existe en Tier 1, `mergeTierMembers` deja las
 * horas de la fila Tier 2 en `tier2_horas_aprobadas`. Esas mandan para la
 * PAGA, mientras que la racha/historial siguen leyendo las horas Tier 1. El
 * override va ANTES de `racha.mesConDatos` a proposito: si no, un graduado
 * Tier 1 con fila diaria en 0 cobraria 0 aunque Train Them AI le reporte
 * horas. Y no se pisa un 0 real de Tier 2: la comprobacion es por presencia
 * del campo, no por `> 0`.
 */
export function getHorasMes(
  member:
    | (Pick<EquipoMember, "horas_aprobadas" | "prev_month"> & {
        tier?: EquipoMember["tier"];
        tier2_horas_aprobadas?: string | null;
        racha?: (RachaInfo & { horasMes?: number; mesConDatos?: boolean }) | null;
      })
    | null
    | undefined
): number {
  if (!member) return 0;
  // Horas del miembro en Tier 1 (equipo_empowerlink). Se resuelve con el mismo
  // criterio que para un miembro Tier 1 puro: fila de get_podio_mes si existe,
  // si no horas_aprobadas menos prev_month.
  const horasTier1 = (): number => {
    // Si hay fila en get_podio_mes, sus horas mandan INCLUSO cuando son 0: un 0
    // real de daily_podio significa "este ciclo no produjo nada" y hay que pagar
    // 0, no caer al acumulado (que contaría lo ya pagado). El flag `mesConDatos`
    // es lo que distingue "tiene fila en 0" de "no tiene fila": con un simple
    // `> 0` no se podría diferenciar y se pagaría de más.
    if (member.racha && member.racha.mesConDatos) return member.racha.horasMes ?? 0;
    return getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
  };

  if (
    member.tier === 2 &&
    member.tier2_horas_aprobadas != null &&
    member.tier2_horas_aprobadas !== ""
  ) {
    // Miembro en ambos tiers (fusionado por mergeTierMembers): las horas de
    // Tier 1 (equipo_empowerlink) y las de Tier 2 (roster TTAI) son fuentes
    // independientes y ambas cuentan para el pago del mes. Antes solo se
    // tomaban las de Tier 2 y las de Tier 1 se quedaban solo para la racha,
    // dejando sin reflejar horas que el agente ya produjo en Tier 1.
    return parseHoras(member.tier2_horas_aprobadas) + horasTier1();
  }

  if (member.racha && member.racha.mesConDatos) return member.racha.horasMes ?? 0;
  return getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
}
