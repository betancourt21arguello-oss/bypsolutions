import type { MemberTier, PagoInfo } from "../types";
import { mesActivo } from "./periodo";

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
export const TARIFA_CAMBIO_MES = "2026-12";

export const TARIFA_BASE = 2.0;
export const TARIFA_RACHA = 2.5;
export const TARIFA_EXCEDENTE = 3.33;

export const TARIFA_T2_1 = 2.0; // 1–50 h
export const TARIFA_T2_2 = 2.5; // 51–80 h
export const TARIFA_T2_3 = 3.0; // 81–100 h
export const TARIFA_T2_4 = 3.5; // 101+ h

/** Meta mensual de horas Tier 1: al alcanzarla sube la tarifa base. */
export const META_MENSUAL_HORAS = 100;
/** Meta Tier 2 vigente: 101 h (ahí se alcanza la tarifa máxima). */
export const META_T2_HORAS = 101;
/**
 * Horas del mes cerrado para ascender dentro de la familia Tier 2:
 *   Tier 2 → Tier 2 Pro y Tier 2 Pro → Tier 2 Elite al llegar a 115 h.
 * La tarifa NO cambia: Pro/Elite siguen a $3.50/h (tramo 101+).
 */
export const UMBRAL_T2_PRO = 115;

/** Tabla vieja (antes de 2026-12), conservada para el archivo de meses. */
const TARIFA_EXCEDENTE_LEGACY = 3.3344;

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
  return esTarifaNueva(periodo) ? TARIFA_EXCEDENTE : TARIFA_EXCEDENTE_LEGACY;
}

/** Tramos Tier 2 (tarifa única por tramo) del mes indicado. */
export function getTramosTier2(periodo?: string | null): Tramo[] {
  return esTarifaNueva(periodo) ? T2_NUEVAS : T2_LEGACY;
}

/** Meta Tier 2 del mes indicado: hora en la que arranca la tarifa máxima. */
export function getMetaT2Horas(periodo?: string | null): number {
  const tramos = getTramosTier2(periodo);
  for (let i = tramos.length - 1; i >= 0; i--) {
    if (tramos[i].hasta != null) return (tramos[i].hasta as number) + 1;
  }
  return META_T2_HORAS;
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
  if (horas <= 0) return 0;
  const tramos = getTramosTier2(periodo);
  for (let i = 0; i < tramos.length; i++) {
    const t = tramos[i];
    if (t.hasta == null || horas <= t.hasta) return i + 1;
  }
  return tramos.length;
}

export function getTarifaTier2(horas: number, periodo?: string | null): number {
  if (horas <= 0) return 0;
  const tramos = getTramosTier2(periodo);
  for (const t of tramos) {
    if (t.hasta == null || horas <= t.hasta) return t.tarifa;
  }
  return tramos[tramos.length - 1].tarifa;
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
  const horas = Math.max(0, horasMes);

  if (tier === 0) {
    const pagoTotal = horas * TARIFA_BASE;
    return {
      horas,
      enRacha,
      tier: 0,
      metaAlcanzada: false,
      tarifaBase: TARIFA_BASE,
      horasBase: horas,
      pagoBase: pagoTotal,
      horasExcedente: 0,
      tarifaExcedente: 0,
      pagoExcedente: 0,
      pagoTotal,
      tarifaEfectiva: TARIFA_BASE,
      horasTier1: 0,
      pagoTier1: 0,
    };
  }

  if (tier === 2) {
    const tarifaBase = getTarifaTier2(horas, periodo);
    const pagoTotal = horas * tarifaBase;
    return {
      horas,
      enRacha,
      tier: 2,
      metaAlcanzada: horas >= getMetaT2Horas(periodo),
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

  const tarifaExcedente = getTarifaExcedente(periodo);
  const tarifaBase = metaAlcanzada ? TARIFA_RACHA : TARIFA_BASE;
  const pagoBase = horasBase * tarifaBase;
  const pagoExcedente = horasExcedente * tarifaExcedente;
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
    tarifaExcedente,
    pagoExcedente,
    pagoTotal,
    tarifaEfectiva: horas > 0 ? pagoTotal / horas : 0,
    horasTier1: 0,
    pagoTier1: 0,
  };
}
