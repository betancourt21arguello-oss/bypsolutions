import { PagoInfo } from "../types";

/**
 * TARIFAS VIGENTES (sistema de rachas)
 * ---------------------------------------------------------------------------
 *   Sin racha y con menos de 100h del mes ....... $2.00 / hora
 *   En racha (<100h) ........................... $2.50 / hora
 *   Meta del mes alcanzada (>=100h) ............ $2.50 / hora las primeras 100h
 *   Cada hora por encima de 100h ............... $3.3344 / hora
 *
 * La tarifa de $2.80/h y los tramos de 140h/160h quedaron ELIMINADOS.
 * El pago del mes se recalcula completo cada vez que cambia la racha.
 */
export const TARIFA_BASE = 2.0;
export const TARIFA_RACHA = 2.5;
export const TARIFA_EXCEDENTE = 3.3344;

/** Meta mensual de horas: al alcanzarla se enciende el robot y sube la tarifa base. */
export const META_MENSUAL_HORAS = 100;

/** Las primeras 100h del mes se pagan a tarifa base; el resto a tarifa excedente. */
export function calcPago(
  horasMes: number,
  enRacha: boolean
): PagoInfo {
  const horas = Math.max(0, horasMes);
  const metaAlcanzada = horas >= META_MENSUAL_HORAS;

  const horasBase = Math.min(horas, META_MENSUAL_HORAS);
  const horasExcedente = Math.max(0, horas - META_MENSUAL_HORAS);

  // La racha sube la tarifa base; la meta alcanzada también (robot encendido).
  const tarifaBase = enRacha || metaAlcanzada ? TARIFA_RACHA : TARIFA_BASE;

  const pagoBase = horasBase * tarifaBase;
  const pagoExcedente = horasExcedente * TARIFA_EXCEDENTE;
  const pagoTotal = pagoBase + pagoExcedente;

  return {
    horas,
    enRacha,
    metaAlcanzada,
    tarifaBase,
    horasBase,
    pagoBase,
    horasExcedente,
    tarifaExcedente: TARIFA_EXCEDENTE,
    pagoExcedente,
    pagoTotal,
    tarifaEfectiva: horas > 0 ? pagoTotal / horas : 0,
  };
}
