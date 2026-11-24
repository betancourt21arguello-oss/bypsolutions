import type { AjusteManual, EquipoMember, RachaInfo } from "../types";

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
 * resta prev_month cuando tiene un valor numÃ©rico mayor a 0.
 *   prev_month NULL / "" / "0"  â†’  devuelve las horas sin cambios.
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
 * Fuente primaria: `daily_podio` vÃ­a get_podio_mes (RPC 20240101000051), que
 * expone `horas_mes = SUM(horas_del_dia)`. Es la base del PAGO porque es la
 * misma que usa la planilla (scripts/export_planilla_pago.mjs) y el total de
 * producciÃ³n que reporta EmpowerLink. Las horas aprobadas del mes se muestran
 * por separado (`horasMesAprobadas`) para el desglose, pero NO se usan para
 * pagar: la serie de aprobadas estÃ¡ fechada por dÃ­a de aprobaciÃ³n y al inicio
 * de mes arrastra trabajo del mes anterior (Dennych: 17.6h aprobadas el 01/11
 * por trabajo del 31/10), inflando el mes corriente.
 *
 * Respaldo: `horas_aprobadas âˆ’ prev_month`, el mÃ©todo anterior. Se usa solo si
 * el miembro no tiene fila en get_podio_mes (nunca ha entrado al exportador).
 * Verificado en producciÃ³n: 0 de 139 miembros tienen horas aprobadas sin fila
 * en daily_podio, asÃ­ que el respaldo es puramente defensivo.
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
    | (Pick<EquipoMember, "horas_aprobadas" | "prev_month" | "ttapi"> & {
        tier?: EquipoMember["tier"];
        tier2_horas_aprobadas?: string | null;
        /** Horas de Tier 1 (equipo_empowerlink / daily_podio fuente tier_1) del mes corriente. */
        horasTier1?: number;
        /** Horas diarias Tier 2 del API (equipo_tier2_daily) sumadas del mes corriente. */
        horasTier2Api?: number;
        /** Ajuste manual del mes en horas (positivo o negativo). */
        ajusteManual?: AjusteManual | null;
        racha?:
          | (RachaInfo & {
              horasMes?: number;
              mesConDatos?: boolean;
              horasMesAprobadas?: number | null;
            })
          | null;
      })
    | null
    | undefined
): number {
  if (!member) return 0;

  if (member.tier === 2) {
    // APROBADAS DEL MES (EmpowerLink) desde get_podio_mes.horas_aprobadas_mes.
    // Es la cifra que el cliente reconoce como aprobada; se muestra y se paga.
    // Si no hay fila de mes, se cae al acumulado vivo de equipo_empowerlink
    // (horas_aprobadas - prev_month), que es el unico respaldo disponible.
    const horasAprobadasMes =
      member.racha?.mesConDatos && member.racha.horasMesAprobadas != null
        ? member.racha.horasMesAprobadas
        : getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);

    // Horas ACEPTADAS del mes en TTAI (roster en Supabase, ya sincronizado).
    // Se SUMAN a las aprobadas de EmpowerLink: son clientes/workstreams
    // distintos. El respaldo (semanas del API) solo aplica si el roster no trae
    // el dato, para no perder el numero cuando el sync aun no corrio.
    const apiHoras = member.horasTier2Api ?? 0;
    const horasApiFallback = member.ttapi
      ? member.ttapi.semanaEnCurso + member.ttapi.semanaPasada
      : 0;
    const ttaiHoras = apiHoras > 0 ? apiHoras : horasApiFallback;
    const ajusteHoras = member.ajusteManual?.ajuste_manual_monto ?? 0;

    if (ttaiHoras > 0) {
      return horasAprobadasMes + ttaiHoras + ajusteHoras;
    }
    if (
      member.tier2_horas_aprobadas != null &&
      member.tier2_horas_aprobadas !== ""
    ) {
      return parseHoras(member.tier2_horas_aprobadas) + ajusteHoras;
    }
    return horasAprobadasMes + ajusteHoras;
  }

  if (member.racha && member.racha.mesConDatos) return member.racha.horasMes ?? 0;
  return getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
}

/**
 * Horas de Tier 1 (equipo_empowerlink) de un miembro fusionado.
 * Se resuelve con el mismo criterio que para un miembro Tier 1 puro:
 * fila de get_podio_mes si existe, si no horas_aprobadas menos prev_month.
 * Devuelve 0 para miembros que no son Tier 1 o no tienen horas de Tier 1.
 */
export function getHorasMesTier1(
  member:
    | (Pick<EquipoMember, "horas_aprobadas" | "prev_month"> & {
        tier?: EquipoMember["tier"];
        racha?: (RachaInfo & { horasMes?: number; mesConDatos?: boolean }) | null;
      })
    | null
    | undefined
): number {
  if (!member) return 0;
  // Si hay fila en get_podio_mes, sus horas mandan INCLUSO cuando son 0.
  if (member.racha && member.racha.mesConDatos) return member.racha.horasMes ?? 0;
  return getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
}
