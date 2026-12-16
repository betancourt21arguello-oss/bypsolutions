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
        /**
         * Tier del ROSTER: la fuente de horas depende del roster, NO del tier
         * efectivo del mes. Un agente degradado a Tier 1 sigue cobrando sus
         * horas Tier 2 (ya las trabajó) y uno ascendido a Tier 2 sigue
         * contando sus horas Tier 1. Ver utils/tierEstado.ts.
         */
        tierBase?: EquipoMember["tier"];
        tier2_horas_aprobadas?: string | null;
        /** Horas de Tier 1 (equipo_empowerlink / daily_podio fuente tier_1) del mes corriente. */
        horasTier1?: number;
        /** Horas diarias Tier 2 del API (equipo_tier2_daily) sumadas del mes corriente. */
        horasTier2Api?: number;
        /** Horas ACEPTADAS de TTAI New Codes del mes corriente (solo Tier 0). */
        horasNewCodes?: number;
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

  // La rama de HORAS la decide el tier del roster (tierBase); el tier
  // efectivo (member.tier) solo manda en la tarifa. Si tierBase no viene
  // (llamadas viejas sin el campo), se asume igual al efectivo.
  const tierHoras = member.tierBase ?? member.tier;

  if (tierHoras === 0) {
    // TIER 0: horas del mes = normales (mismo criterio que Tier 1: aprobadas
    // del mes si hay fila en get_podio_mes; si no, acumulado − prev_month)
    // + horas ACEPTADAS de TTAI New Codes del mes. El ajuste en horas se
    // suma en getPago() (como Tier 1), no aquí.
    const normales =
      member.racha && member.racha.mesConDatos
        ? member.racha.horasMesAprobadas ?? 0
        : getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
    const newCodes = member.horasNewCodes ?? 0;
    return normales + newCodes;
  }

  if (tierHoras === 2) {
    // APROBADAS DEL MES (EmpowerLink) desde get_podio_mes.horas_aprobadas_mes.
    // Solo lo aprobado DENTRO del mes. Sin fila del mes = 0: no se arrastra el
    // acumulado vivo porque al cambiar de mes debe reiniciarse.
    const horasAprobadasMes =
      member.racha?.mesConDatos && member.racha.horasMesAprobadas != null
        ? member.racha.horasMesAprobadas
        : 0;

    // TTAI (Tier 2) del MES: SOLO lo aprobado dentro del mes corriente, es decir
    // la suma de los deltas diarios de equipo_tier2_daily (lo calcula App.tsx en
    // horasTier2Api). Antes aquí se usaba `ttapi.accepted_hours`, que es un
    // acumulado histórico que NO se reinicia al cambiar de mes: al empezar
    // diciembre mostraba las ~46h de noviembre de Richard.
    const ttaiHoras = member.horasTier2Api ?? 0;
    const ajuste = member.ajusteManual;
    // Si el ajuste esta expresado en dolares (ajuste_manual_dolares > 0) no se
    // suma a las horas: se paga tal cual en getPago(). Solo las ajustes en
    // horas (ajuste_manual_monto, dolares = 0) aumentan las horas a pagar.
    const ajusteEsDolares = ajuste?.ajuste_manual_dolares != null && ajuste.ajuste_manual_dolares > 0;
    const ajusteHoras = ajusteEsDolares ? 0 : (ajuste?.ajuste_manual_monto ?? 0);

    return horasAprobadasMes + ttaiHoras + ajusteHoras;
  }

  // TIER 1: el podio cuenta HORAS APROBADAS del mes (no producción). Si la RPC
  // del mes no trae el desglose aprobado, se usa 0: así el contador arranca en
  // 0 cada mes y crece solo cuando EmpowerLink aprueba horas.
  if (member.racha && member.racha.mesConDatos) {
    return member.racha.horasMesAprobadas ?? 0;
  }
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
  // Si hay fila en get_podio_mes, mandan las horas APROBADAS del mes (no la
  // producción). Es el mismo criterio que getHorasMes: el contador se reinicia
  // cada mes y solo suma lo aprobado.
  if (member.racha && member.racha.mesConDatos) {
    return member.racha.horasMesAprobadas ?? 0;
  }
  return getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
}
