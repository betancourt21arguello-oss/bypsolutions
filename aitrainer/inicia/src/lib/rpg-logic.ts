/**
 * Lógica pura de la experiencia RPG (?v=2). Sin React ni DOM: se prueba con `npm test`.
 *
 * Toda tarifa, tramo, regla de pago o lista de tareas sale de `rules.ts`.
 * Este archivo solo agrega:
 *  - valores de presentación (barras de atributos 0–100, horas representativas de cada tramo);
 *  - agrupación de misiones por categoría con nombre en español (la lista base viene de rules.ts).
 */

import {
  BONUS_TASKS,
  overclockTarifaNivel2,
  caminoRecomendado,
  esTareaBonus,
  overclockPagoMes1,
  overclockPagoNivel2,
  strikerBovedaAplica,
  strikerPago,
  strikerSaldo,
  strikerTarifasEfectivas,
  STRIKER_BOVEDA,
  vanguardiaPago,
  type Camino,
  type CuentasDisponibles,
  type HorasBucket,
  type Prioridad,
  STRIKER_TRAMOS,
  OVERCLOCK,
  VANGUARDIA,
} from "./rules.ts";

export type Respuestas = {
  edad18: boolean;
  camara: "0.5x" | "0.6x";
  horas: HorasBucket;
  cuentas: CuentasDisponibles;
  prioridad: Prioridad;
};

/** Horas representativas de cada tramo del escáner (valor inicial del simulador). */
export const HORAS_REPRESENTATIVAS: Record<HorasBucket, number> = {
  menos_50: 30,
  "50_99": 75,
  "100_mas": 120,
};

export function caminoDesdeRespuestas(r: Respuestas): Camino {
  return caminoRecomendado(r.prioridad, r.cuentas);
}

// ----------------------------------------------------------------------------
// Atributos (barras 0–100). Son heurísticas de presentación, no tarifas.
// ----------------------------------------------------------------------------

export type Atributos = { estabilidad: number; potencial: number; liquidez: number };

const clamp100 = (n: number): number => Math.max(0, Math.min(100, Math.round(n)));

/** Potencial = pago por hora efectivo frente al tramo más alto de STRIKER (referencia 4.25 USD/h). */
const REF_POTENCIAL_USD_H = STRIKER_TRAMOS[STRIKER_TRAMOS.length - 1].bonus;

export const ESTABILIDAD_BASE: Record<Camino, number> = { VANGUARDIA: 88, OVERCLOCK: 72, STRIKER: 58 };
export const LIQUIDEZ_BASE: Record<Camino, number> = { VANGUARDIA: 66, OVERCLOCK: 36, STRIKER: 94 };

export function atributos(camino: Camino, horas: number, horasBonus = 0, experienciaPrevia = false): Atributos {
  const sim = simularGanancias({ camino, horas, horasBonus, experienciaPrevia });
  const potencial = sim.horas > 0 ? (sim.total / sim.horas) / REF_POTENCIAL_USD_H * 100 : 0;
  return {
    estabilidad: clamp100(ESTABILIDAD_BASE[camino]),
    potencial: clamp100(potencial),
    liquidez: clamp100(LIQUIDEZ_BASE[camino]),
  };
}

// ----------------------------------------------------------------------------
// Simulador de ganancias (USD). Usa solo funciones de rules.ts.
// ----------------------------------------------------------------------------

export type SimInput = {
  camino: Camino;
  horas: number;
  /** Solo STRIKER: parte de las horas que son bonus. */
  horasBonus?: number;
  /** Solo OVERCLOCK: horas del mes anterior (≥101 activa Nivel 2). */
  horasMesAnterior?: number;
  /** Solo STRIKER: experiencia previa POV (+10% en normal y bonus). */
  experienciaPrevia?: boolean;
};

export type SimResultado = {
  camino: Camino;
  horas: number;
  total: number;
  /** Etiqueta corta del cálculo (p. ej. "Mes 1" o "Nivel 2"). */
  etiqueta: string;
  horasBonus: number;
};

export function simularGanancias(input: SimInput): SimResultado {
  const horas = Math.max(0, Math.min(200, Math.round(input.horas)));
  if (input.camino === "VANGUARDIA") {
    return { camino: "VANGUARDIA", horas, total: vanguardiaPago(horas, 1), etiqueta: "Quincena · mes 1", horasBonus: 0 };
  }
  if (input.camino === "OVERCLOCK") {
    const nivel2 = (input.horasMesAnterior ?? 0) >= 101;
    const total = nivel2 ? overclockPagoNivel2(horas) : overclockPagoMes1(horas);
    return { camino: "OVERCLOCK", horas, total, etiqueta: nivel2 ? "Nivel 2" : "Mes 1", horasBonus: 0 };
  }
  const bonus = Math.max(0, Math.min(horas, Math.round(input.horasBonus ?? 0)));
  const pago = strikerPago({
    horasNormalesAprobadas: horas - bonus,
    horasBonusAprobadas: bonus,
    retirosDelMes: [],
    experienciaPrevia: input.experienciaPrevia ?? false,
  });
  return { camino: "STRIKER", horas, total: pago.subtotal, etiqueta: `Tramo ${pago.tramo.hastaHoras === Number.POSITIVE_INFINITY ? "51+" : "hasta " + pago.tramo.hastaHoras + " h"}`, horasBonus: bonus };
}

// ----------------------------------------------------------------------------
// Bóveda (STRIKER): saldo dual. Nunca muestra DISPONIBLE sin aprobación.
// ----------------------------------------------------------------------------

export type BovedaVista = {
  enValidacion: number;
  disponible: number;
  puedeExtraer: boolean;
  bonoPorcentaje: number;
};

/** Vista previa: el monto simulado queda EN VALIDACIÓN hasta que se apruebe. */
export function bovedaVista(montoSimulado: number): BovedaVista {
  const saldo = strikerSaldo([{ monto: montoSimulado, estado: "validando" }]);
  return {
    enValidacion: saldo.enValidacion,
    disponible: saldo.disponible,
    puedeExtraer: saldo.disponible > 0,
    bonoPorcentaje: Math.round(STRIKER_BOVEDA.porcentaje * 100),
  };
}

export function bovedaBonoAplica(retiros: readonly number[]): boolean {
  return strikerBovedaAplica(retiros);
}

// ----------------------------------------------------------------------------
// Misiones bonus agrupadas por categoría (nombres en español para la UI).
// ----------------------------------------------------------------------------

export type MisionCategoria = "Hogar" | "Exterior" | "Vehículo" | "Logística";

export const MISIONES: Record<string, { titulo: string; categoria: MisionCategoria }> = {
  "Pump Gas": { titulo: "Cargar gasolina", categoria: "Vehículo" },
  "Air Filter Replacement": { titulo: "Cambiar filtro de aire", categoria: "Vehículo" },
  "Loading or Unloading a Vehicle": { titulo: "Cargar o descargar un vehículo", categoria: "Vehículo" },
  "Pack a Cooler": { titulo: "Preparar una nevera de viaje", categoria: "Exterior" },
  "Pack and Ship a Box": { titulo: "Empacar y enviar una caja", categoria: "Logística" },
  "Camping Setup & Teardown (Outdoors)": { titulo: "Armar y desarmar campamento", categoria: "Exterior" },
  "Connect a Hose or Sprinkler": { titulo: "Conectar manguera o aspersor", categoria: "Hogar" },
  "Grilling & Barbecue": { titulo: "Asar en la parrilla", categoria: "Exterior" },
  "Pool Maintenance": { titulo: "Mantenimiento de piscina", categoria: "Exterior" },
  "Receive a Delivery at the Door": { titulo: "Recibir un paquete en la puerta", categoria: "Logística" },
};

export const CATEGORIAS_MISION: readonly MisionCategoria[] = ["Hogar", "Exterior", "Vehículo", "Logística"];

export type GrupoMisiones = { categoria: MisionCategoria; misiones: { titulo: string; nombreBase: string }[] };

/** Agrupa las misiones de BONUS_TASKS (rules.ts) por categoría, sin inventar nombres. */
export function misionesAgrupadas(): GrupoMisiones[] {
  const grupos = new Map<MisionCategoria, { titulo: string; nombreBase: string }[]>();
  for (const nombreBase of BONUS_TASKS) {
    const meta = MISIONES[nombreBase];
    if (!meta || !esTareaBonus(nombreBase)) continue;
    const lista = grupos.get(meta.categoria) ?? [];
    lista.push({ titulo: meta.titulo, nombreBase });
    grupos.set(meta.categoria, lista);
  }
  return CATEGORIAS_MISION.filter((c) => grupos.has(c)).map((c) => ({ categoria: c, misiones: grupos.get(c)! }));
}

// ----------------------------------------------------------------------------
// Tarifas visibles en ?v=2. Los números salen de rules.ts (no se escriben a mano).
// ----------------------------------------------------------------------------

const usd = (n: number): string => `$${n.toFixed(2)}`;
const usdTarifa = (n: number): string => `$${n.toFixed(3)}`;

export function tarifasVisibles(camino: Camino, experienciaPrevia = false): string[] {
  if (camino === "VANGUARDIA") {
    return [
      `Mes 1: ${usd(VANGUARDIA.tarifaMes1)}/h aprobada.`,
      `Desde el mes 2: ${usd(VANGUARDIA.tarifaDesdeMes2)}/h aprobada.`,
      "Cortes: aprobado del 20 al 4 se paga el día 15 · aprobado del 5 al 19 se paga el día 30 (en febrero, último día).",
    ];
  }
  if (camino === "OVERCLOCK") {
    return [
      `Mes 1: ${usd(OVERCLOCK.tarifaBase)}/h hasta ${OVERCLOCK.horasTramoCompleto} h.`,
      `Desde la hora ${OVERCLOCK.horasTramoCompleto + 1}: ${usd(OVERCLOCK.tarifaCienHoras)}/h en las primeras ${OVERCLOCK.horasTramoCompleto} h y ${usd(OVERCLOCK.tarifaMarginalTrasCien)}/h por cada hora adicional.`,
      `Nivel 2 (si cerraste ${OVERCLOCK.umbralNivel2} h o más el mes anterior): ${usd(overclockTarifaNivel2(50))}/h hasta 50 h · ${usd(overclockTarifaNivel2(100))}/h de 51 a 100 h · ${usd(overclockTarifaNivel2(101))}/h desde 101 h, en todas las horas del mes.`,
    ];
  }
  const [t1, t2, t3] = strikerTarifasEfectivas(experienciaPrevia);
  const extra = experienciaPrevia ? " Incluye bonificación por experiencia previa." : "";
  return [
    `1–${t1.hastaHoras} h aprobadas: ${usdTarifa(t1.normal)} normal / ${usdTarifa(t1.bonus)} bonus por hora.${extra}`,
    `${t1.hastaHoras + 1}–${t2.hastaHoras} h: ${usdTarifa(t2.normal)} normal / ${usdTarifa(t2.bonus)} bonus por hora.`,
    `${t2.hastaHoras + 1}+ h: ${usdTarifa(t3.normal)} normal / ${usdTarifa(t3.bonus)} bonus por hora.`,
    `Bóveda: +${Math.round(STRIKER_BOVEDA.porcentaje * 100)}% sobre tus ganancias bonus ya ajustadas si haces un solo retiro de ${usd(STRIKER_BOVEDA.retiroMinimo)} o más en el mes.`,
  ];
}
