import { PagoInfo } from "../types";

/**
 * TARIFAS VIGENTES (sistema de rachas)
 * ---------------------------------------------------------------------------
 *   Con menos de 100h del mes ............ $2.00 / hora
 *   Al alcanzar 100h del mes ............ $2.50 / hora las primeras 100h
 *   Cada hora por encima de 100h ........ $3.3344 / hora
 *
 * LA RACHA NO SUBE LA TARIFA. Es un reconocimiento VISUAL (semana en verde,
 * robot en estado RACHA, historial de rachas) y nada más. El único premium es
 * la meta de 100h del mes.
 *
 * Por qué (decisión del 2026-09-28): antes la racha daba $2.50/h, lo que
 * mezclaba dos cosas distintas. La racha mide CONSISTENCIA (25h producidas
 * cada semana) y la meta de 100h mide VOLUMEN. Un agente puede mantener la
 * racha y tener 30h de mes, sin haber llegado a la meta: cobrar $2.50 por eso
 * era premiar la constancia con la tarifa del volumen. Ahora la racha se ve
 * verde y motiva, pero el dinero depende solo de las horas.
 *
 * Tampoco castiga a quien llega a 100h sin racha: la meta se cumple igual.
 * Ver .kilo/plans/1790466250342-podio-payment-streak-gamification.md
 * ("Streaks are visual progress indicators only").
 *
 * La tarifa de $2.80/h y los tramos de 140h/160h quedaron ELIMINADOS.
 * El pago del mes se recalcula completo cada vez que cambian las horas.
 */
export const TARIFA_BASE = 2.0;
export const TARIFA_RACHA = 2.5;
export const TARIFA_EXCEDENTE = 3.3344;

/** Meta mensual de horas: al alcanzarla se enciende el robot y sube la tarifa base. */
export const META_MENSUAL_HORAS = 100;

/** Las primeras 100h del mes se pagan a tarifa base; el resto a tarifa excedente.
 *
 * @param enRacha se recibe para mantener la firma y porque varias vistas lo
 *   necesitan para pintar el estado visual, pero NO participa en el cálculo:
 *   la racha no sube la tarifa. Ver el encabezado del archivo.
 */
export function calcPago(
  horasMes: number,
  enRacha: boolean
): PagoInfo {
  const horas = Math.max(0, horasMes);
  const metaAlcanzada = horas >= META_MENSUAL_HORAS;

  const horasBase = Math.min(horas, META_MENSUAL_HORAS);
  const horasExcedente = Math.max(0, horas - META_MENSUAL_HORAS);

  // SOLO la meta de 100h sube la tarifa base. `enRacha` se ignora a propósito:
  // mantener la racha ya se premia con la semana en verde y el robot encendido
  // en estado RACHA, que es reconocimiento, no dinero.
  const tarifaBase = metaAlcanzada ? TARIFA_RACHA : TARIFA_BASE;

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
