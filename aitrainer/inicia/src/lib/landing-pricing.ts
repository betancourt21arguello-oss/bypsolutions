/**
 * Datos de la landing de tarifas (calculadora, tabla, ejemplos y cómo cobras).
 * Funciones puras: todo sale de `rules.ts` (fuente única) y del simulador de `rpg-logic.ts`.
 * Se prueba con `npm test`.
 */

import {
  CAMINOS,
  CICLO_PAGO,
  CUENTAS_MAX,
  OVERCLOCK,
  STRIKER_BOVEDA,
  STRIKER_TRAMOS,
  VANGUARDIA,
  overclockTarifaNivel2,
  type Camino,
} from "./rules.ts";
import { simularGanancias } from "./rpg-logic.ts";

/** Mismo factor que el resto del programa (semanas por mes). */
export const SEMANAS_POR_MES = 4.33;

export function horasMesDesdeSemana(horasSemana: number): number {
  return Math.round(Math.max(0, horasSemana) * SEMANAS_POR_MES);
}

/** Formato USD con dos decimales, p. ej. "$316.60". */
export function usd(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export type EstimadoInput = {
  camino: Camino;
  horasSemana: number;
  /** Solo OVERCLOCK: ¿el mes anterior cerró con ≥101 h (Nivel 2)? */
  nivel2?: boolean;
};

export type Estimado = {
  horasMes: number;
  /** Valor principal mostrado. En STRIKER es el escenario solo con tareas normales. */
  principal: number;
  /** STRIKER: rango normal → todo bonus. Para otros caminos, igual a `principal`. */
  max: number;
  etiqueta: string;
};

export function calcularEstimado({ camino, horasSemana, nivel2 = false }: EstimadoInput): Estimado {
  const horasMes = horasMesDesdeSemana(horasSemana);
  if (camino === "STRIKER") {
    const normal = simularGanancias({ camino, horas: horasMes, horasBonus: 0 });
    const bonus = simularGanancias({ camino, horas: horasMes, horasBonus: horasMes });
    return { horasMes, principal: normal.total, max: bonus.total, etiqueta: "Solo tareas normales" };
  }
  const r = simularGanancias({
    camino,
    horas: horasMes,
    horasMesAnterior: camino === "OVERCLOCK" && nivel2 ? OVERCLOCK.umbralNivel2 : 0,
  });
  const etiqueta =
    camino === "VANGUARDIA" ? "Mes 1 · quincenal" : nivel2 ? "Nivel 2 · mensual" : "Nivel 1 · mensual";
  return { horasMes, principal: r.total, max: r.total, etiqueta };
}

export type FilaTarifa = {
  camino: Camino;
  tramo: string;
  normal: string;
  /** "—" si el tramo no tiene tarifa bonus. */
  bonus: string;
};

/** Filas de la tabla comercial, todas leídas de rules.ts. */
export function filasTarifas(): FilaTarifa[] {
  const [t1, t2, t3] = STRIKER_TRAMOS;
  const sinBonus = "—";
  return [
    { camino: "VANGUARDIA", tramo: "Mes 1 (quincenal)", normal: usd(VANGUARDIA.tarifaMes1), bonus: sinBonus },
    { camino: "VANGUARDIA", tramo: "Desde el mes 2", normal: usd(VANGUARDIA.tarifaDesdeMes2), bonus: sinBonus },
    { camino: "OVERCLOCK", tramo: "Nivel 1 · 1–100 h", normal: usd(OVERCLOCK.tarifaBase), bonus: sinBonus },
    {
      camino: "OVERCLOCK",
      tramo: "Nivel 1 · 101+ h (100 primeras / desde la 101)",
      normal: `${usd(OVERCLOCK.tarifaCienHoras)} / ${usd(OVERCLOCK.tarifaMarginalTrasCien)}`,
      bonus: sinBonus,
    },
    { camino: "OVERCLOCK", tramo: "Nivel 2 · 1–50 h", normal: usd(overclockTarifaNivel2(50)), bonus: sinBonus },
    { camino: "OVERCLOCK", tramo: "Nivel 2 · 51–100 h", normal: usd(overclockTarifaNivel2(100)), bonus: sinBonus },
    { camino: "OVERCLOCK", tramo: "Nivel 2 · 101+ h", normal: usd(overclockTarifaNivel2(101)), bonus: sinBonus },
    { camino: "STRIKER", tramo: `1–${t1.hastaHoras} h aprobadas`, normal: usd(t1.normal), bonus: usd(t1.bonus) },
    {
      camino: "STRIKER",
      tramo: `${t1.hastaHoras + 1}–${t2.hastaHoras} h aprobadas`,
      normal: usd(t2.normal),
      bonus: usd(t2.bonus),
    },
    { camino: "STRIKER", tramo: `${t2.hastaHoras + 1}+ h aprobadas`, normal: usd(t3.normal), bonus: usd(t3.bonus) },
  ];
}

export type EjemploLanding = { horas: number; camino: Camino; etiqueta: string; total: number };

/** Tres ejemplos mensuales, uno por camino, calculados con el simulador. */
export function ejemplosLanding(): EjemploLanding[] {
  const h = 120;
  const v = simularGanancias({ camino: "VANGUARDIA", horas: 100 });
  const o = simularGanancias({ camino: "OVERCLOCK", horas: h });
  const s = simularGanancias({ camino: "STRIKER", horas: h, horasBonus: 0 });
  return [
    { horas: 100, camino: "VANGUARDIA", etiqueta: "Mes 1 · quincenal", total: v.total },
    { horas: h, camino: "OVERCLOCK", etiqueta: "Nivel 1 · mensual", total: o.total },
    { horas: h, camino: "STRIKER", etiqueta: "Solo tareas normales", total: s.total },
  ];
}

export type FichaCamino = { camino: Camino; ciclo: string; cuentas: string };

/** Ciclo de pago y cuentas por camino (para la sección «Cómo cobras»). */
export function fichasCamino(): FichaCamino[] {
  return CAMINOS.map((camino) => ({
    camino,
    ciclo: CICLO_PAGO[camino],
    cuentas:
      CUENTAS_MAX[camino] === 1
        ? "1 cuenta por persona"
        : `Hasta ${CUENTAS_MAX[camino]} cuentas por persona (mismo team_id)`,
  }));
}

export const TEXTO_BOVEDA = `Bóveda STRIKER: +${Math.round(STRIKER_BOVEDA.porcentaje * 100)}% sobre tus ganancias de tareas bonus si haces exactamente un retiro en el mes de ${usd(STRIKER_BOVEDA.retiroMinimo)} o más. No aplica a horas normales.`;

export const TEXTO_NIVEL2 = `Al cerrar ${OVERCLOCK.umbralNivel2} h en un mes, el mes siguiente pasas a Nivel 2: todas tus horas se pagan con la tarifa de su tramo.`;
