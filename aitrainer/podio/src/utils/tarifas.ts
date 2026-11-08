import type { MemberTier, PagoInfo } from "../types";

/**
 * TARIFAS VIGENTES — TIER 1 (sistema de rachas)
 * ---------------------------------------------------------------------------
 *   Con menos de 100h del mes ............ $2.00 / hora
 *   Al alcanzar 100h del mes ............ $2.50 / hora las primeras 100h
 *   Cada hora por encima de 100h ........ $3.3344 / hora
 *
 * LA RACHA NO SUBE LA TARIFA. Es un reconocimiento VISUAL (semana en verde,
 * robot en estado RACHA, historial de rachas) y nada más. El único premium es
 * la meta de 100h del mes.
 *
 * TARIFAS TIER 2
 * ---------------------------------------------------------------------------
 *   Tarifa UNICA segun el total de horas aprobadas del mes (no progresiva):
 *     0 h ............ $0
 *     1–50 h ......... $2.50/h  (pago = horas × 2.50)
 *     51–80 h ........ $3.00/h  (pago = horas × 3.00)
 *     81+ h .......... $3.50/h  (pago = horas × 3.50)
 *
 * Al cambiar de tramo se recalcula TODO el mes con la tarifa nueva. No hay
 * pago mixto ni excedente: el total es `horas × tarifa`.
 */
export const TARIFA_BASE = 2.0;
export const TARIFA_RACHA = 2.5;
export const TARIFA_EXCEDENTE = 3.3344;

export const TARIFA_T2_1 = 2.5; // 1–50 h
export const TARIFA_T2_2 = 3.0; // 51–80 h
export const TARIFA_T2_3 = 3.5; // 81+ h

/** Meta mensual de horas Tier 1: al alcanzarla sube la tarifa base. */
export const META_MENSUAL_HORAS = 100;
/** Meta Tier 2: 81 h (ahi se alcanza la tarifa maxima). */
export const META_T2_HORAS = 81;

export function getTarifaTier2(horas: number): number {
  if (horas <= 0) return 0;
  if (horas <= 50) return TARIFA_T2_1;
  if (horas <= 80) return TARIFA_T2_2;
  return TARIFA_T2_3;
}

/**
 * Pago del mes.
 *
 * Tier 1: comportamiento historico (primeras 100h a base/racha y el resto a
 *   excedente). `enRacha` se recibe para mantener la firma y porque varias
 *   vistas lo usan para pintar, pero NO participa en el calculo.
 *
 * Tier 2: tarifa unica por tramo sobre TODAS las horas del mes.
 */
export function calcPago(
  horasMes: number,
  enRacha: boolean,
  tier: MemberTier = 1
): PagoInfo {
  const horas = Math.max(0, horasMes);

  if (tier === 2) {
    const tarifaBase = getTarifaTier2(horas);
    const pagoTotal = horas * tarifaBase;
    return {
      horas,
      enRacha,
      tier: 2,
      metaAlcanzada: horas >= META_T2_HORAS,
      tarifaBase,
      horasBase: horas,
      pagoBase: pagoTotal,
      horasExcedente: 0,
      tarifaExcedente: 0,
      pagoExcedente: 0,
      pagoTotal,
      tarifaEfectiva: tarifaBase,
      horasTier1: 0,
      pagoTier1: 0,
    };
  }

  const metaAlcanzada = horas >= META_MENSUAL_HORAS;
  const horasBase = Math.min(horas, META_MENSUAL_HORAS);
  const horasExcedente = Math.max(0, horas - META_MENSUAL_HORAS);

  const tarifaBase = metaAlcanzada ? TARIFA_RACHA : TARIFA_BASE;
  const pagoBase = horasBase * tarifaBase;
  const pagoExcedente = horasExcedente * TARIFA_EXCEDENTE;
  const pagoTotal = pagoBase + pagoExcedente;

  return {
    horas,
    enRacha,
    tier: 1,
    metaAlcanzada,
    tarifaBase,
    horasBase,
    pagoBase,
    horasExcedente,
    tarifaExcedente: TARIFA_EXCEDENTE,
    pagoExcedente,
    pagoTotal,
    tarifaEfectiva: horas > 0 ? pagoTotal / horas : 0,
    horasTier1: 0,
    pagoTier1: 0,
  };
}
