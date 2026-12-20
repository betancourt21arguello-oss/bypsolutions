import type { MemberTier, PagoInfo } from "../types";
import { mesActivo } from "./periodo";
import {
  TARIFA_BASE,
  TARIFA_RACHA,
  TARIFA_EXCEDENTE,
  TARIFA_CAMBIO_MES,
  META_MENSUAL_HORAS,
  META_T2_HORAS,
  getTarifaExcedente as getTarifaExcedenteCompartida,
  getTarifaTier2 as getTarifaTier2Compartida,
  getMetaT2Horas as getMetaT2HorasCompartida,
  getT2Nivel as getT2NivelCompartida,
  calcPagoCompartido,
} from "./pagoCompartido.js";

/**
 * TARIFAS VIGENTES DESDE 2026-12
 * ---------------------------------------------------------------------------
 *   Tier 0 ................................ $2.00 / hora (plano)
 *
 *   Tier 1
 *     1–99 h del mes ..................... $2.00 / hora
 *     al alcanzar 100 h .................. $2.50 / hora las primeras 100 h
 *     cada hora por encima de 100 h ...... $3.33 / hora
 *
 *   Tier 2 (Oro) — tarifa única según el total de horas del mes:
 *     0 h ................................ $0
 *     1–50 h ............................. $2.00/h  (pago = horas × 2.00)
 *     51–80 h ............................ $2.50/h  (pago = horas × 2.50)
 *     81–100 h ........................... $3.00/h  (pago = horas × 3.00)
 *     101+ h ............................. $3.50/h  (pago = horas × 3.50)
 *
 * Los rangos Tier 2 Pro / Tier 2 Elite NO cambian la tarifa: siguen en el
 * tramo 101+ ($3.50/h). Son reconocimiento y se calculan con las horas del
 * mes CERRADO en utils/tierEstado.ts (ascensos a UMBRAL_T2_PRO = 115h).
 *
 * Las tarifas nuevas aplican a los meses 'YYYY-MM' >= 2026-12. El archivo de
 * meses anteriores (p. ej. ?noviembre2026) sigue calculando con la tabla vieja.
 */

/** Primer mes ('YYYY-MM') al que aplican las tarifas nuevas. */
export {
  TARIFA_BASE,
  TARIFA_RACHA,
  TARIFA_EXCEDENTE,
  TARIFA_CAMBIO_MES,
  META_MENSUAL_HORAS,
  META_T2_HORAS,
};

export const TARIFA_T2_1 = 2.0; // 1–50 h
export const TARIFA_T2_2 = 2.5; // 51–80 h
export const TARIFA_T2_3 = 3.0; // 81–100 h
export const TARIFA_T2_4 = 3.5; // 101+ h
/**
 * Horas del mes cerrado para ascender dentro de la familia Tier 2:
 *   Tier 2 → Tier 2 Pro y Tier 2 Pro → Tier 2 Elite al llegar a 115 h.
 * La tarifa NO cambia: Pro/Elite siguen a $3.50/h (tramo 101+).
 */
export const UMBRAL_T2_PRO = 115;

export interface Tramo {
  hasta: number | null;
  tarifa: number;
}

const T2_NUEVAS: Tramo[] = [
  { hasta: 50, tarifa: TARIFA_T2_1 },
  { hasta: 80, tarifa: TARIFA_T2_2 },
  { hasta: 100, tarifa: TARIFA_T2_3 },
  { hasta: null, tarifa: TARIFA_T2_4 },
];

const T2_LEGACY: Tramo[] = [
  { hasta: 50, tarifa: 2.5 },
  { hasta: 80, tarifa: 3.0 },
  { hasta: null, tarifa: 3.5 },
];

function periodoDe(periodo?: string | null): string {
  return periodo ?? mesActivo().mes;
}

/** ¿El mes indicado usa la tabla nueva (>= 2026-12)? Sin periodo: mes activo. */
export function esTarifaNueva(periodo?: string | null): boolean {
  return periodoDe(periodo) >= TARIFA_CAMBIO_MES;
}

/** Tarifa del excedente Tier 1 (>100 h) para el mes indicado. */
export function getTarifaExcedente(periodo?: string | null): number {
  return getTarifaExcedenteCompartida(periodoDe(periodo));
}

/** Tramos Tier 2 (tarifa única por tramo) del mes indicado. */
export function getTramosTier2(periodo?: string | null): Tramo[] {
  return esTarifaNueva(periodo) ? T2_NUEVAS : T2_LEGACY;
}

/** Meta Tier 2 del mes indicado: hora en la que arranca la tarifa máxima. */
export function getMetaT2Horas(periodo?: string | null): number {
  return getMetaT2HorasCompartida(periodoDe(periodo));
}

/** Umbrales donde cambia la tarifa Tier 2 (p. ej. 51, 81, 101 en la nueva). */
export function getT2Cortes(periodo?: string | null): number[] {
  const tramos = getTramosTier2(periodo);
  const cortes: number[] = [];
  for (const t of tramos.slice(0, -1)) {
    if (t.hasta != null) cortes.push(t.hasta + 1);
  }
  return cortes;
}

/** Nivel Tier 2 (0 = sin horas, 1..4 según el tramo del mes). */
export function getT2Nivel(horas: number, periodo?: string | null): number {
  return getT2NivelCompartida(horas, periodoDe(periodo));
}

export function getTarifaTier2(horas: number, periodo?: string | null): number {
  return getTarifaTier2Compartida(horas, periodoDe(periodo));
}

/**
 * Pago del mes.
 *
 * Tier 0: tarifa plana base.
 * Tier 1: primeras 100 h a base/racha y el resto a excedente.
 * Tier 2: tarifa única por tramo sobre TODAS las horas del mes.
 */
export function calcPago(
  horasMes: number,
  enRacha: boolean,
  tier: MemberTier = 1,
  periodo?: string | null
): PagoInfo {
  return calcPagoCompartido(horasMes, enRacha, tier, periodoDe(periodo));
}
