/**
 * FUENTE ÚNICA DE VERDAD · Encrucijada de tres caminos (Inicia).
 *
 * Todo lo que es tarifa, regla de cuentas, ciclo de pago, lista bonus o texto
 * legal del programa sale de este archivo: landing, calculadora, términos, FAQ,
 * chat y backend lo leen de aquí para no contradecirse.
 *
 * REGLA DE CUMPLIMIENTO: este archivo entra al bundle público. Por eso NO contiene
 * nombres de proveedores, códigos de organización ni tarifas de proveedor. Esos
 * identificadores viven solo en servidor (base de datos y funciones).
 *
 * Funciones puras y sin dependencias: se prueban con `npm test`.
 */

// ============================================================================
// 1 · Caminos
// ============================================================================

export const CAMINOS = ["VANGUARDIA", "OVERCLOCK", "STRIKER"] as const;
export type Camino = (typeof CAMINOS)[number];

export const CAMINO_META: Record<Camino, { nombre: string; color: string; tagline: string }> = {
  VANGUARDIA: { nombre: "VANGUARDIA", color: "#00E5FF", tagline: "Pagos quincenales seguros" },
  OVERCLOCK: { nombre: "OVERCLOCK", color: "#F59E0B", tagline: "Producción mensual en equipo" },
  STRIKER: { nombre: "STRIKER", color: "#10B981", tagline: "Misiones bonus con extracción semanal" },
};

/** Zona horaria de operación: Venezuela (UTC-4, sin horario de verano). */
export const ZONA_OFFSET_HORAS = -4;

// ============================================================================
// 2 · Utilidades
// ============================================================================

const finitoNoNegativo = (n: number): number =>
  Number.isFinite(n) && n > 0 ? n : 0;

const redondear2 = (n: number): number => Math.round(n * 100) / 100;

/** Tramo de horas del escáner de perfil (Paso 2). */
export type HorasBucket = "menos_50" | "50_99" | "100_mas";

export function horasBucket(horas: number): HorasBucket {
  const h = finitoNoNegativo(horas);
  if (h < 50) return "menos_50";
  if (h < 100) return "50_99";
  return "100_mas";
}

// ============================================================================
// 3 · Encrucijada: cuántas cuentas y qué prioridad → camino recomendado
// ============================================================================

/** Paso 2 · prioridad elegida por el lead. */
export type Prioridad = "seguro" | "volumen" | "bonus";

/** Paso 2 · cuentas disponibles: 1 (solo yo) o 2–3 (familiares). */
export type CuentasDisponibles = 1 | 2 | 3;

/**
 * Matriz confirmada:
 *  - 2–3 cuentas (cuentas > 1) → OVERCLOCK, sea cual sea la prioridad.
 *    VANGUARDIA y STRIKER admiten 1 cuenta (CUENTAS_MAX).
 *  - "seguro quincenal" (1 cuenta) → VANGUARDIA
 *  - "escalar por volumen" → OVERCLOCK
 *  - "misiones bonus + viernes" (1 cuenta) → STRIKER
 */
export function caminoRecomendado(prioridad: Prioridad, cuentas: CuentasDisponibles): Camino {
  if (cuentas > 1) return "OVERCLOCK";
  if (prioridad === "seguro") return "VANGUARDIA";
  if (prioridad === "volumen") return "OVERCLOCK";
  return "STRIKER";
}

/** Cuentas máximas por persona/equipo en cada camino. */
export const CUENTAS_MAX: Record<Camino, number> = {
  VANGUARDIA: 1,
  OVERCLOCK: 3, // hasta 3 cuentas vinculadas a un mismo team_id
  STRIKER: 1,
};

/** Un camino admite `n` cuentas si n ≤ máximo del camino. */
export function cuentasPermitidas(camino: Camino, n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= CUENTAS_MAX[camino];
}

// ============================================================================
// 4 · VANGUARDIA (C1) · pagos quincenales con una quincena de desfase
// ============================================================================

export const VANGUARDIA = {
  tarifaMes1: 2.0,
  tarifaDesdeMes2: 2.25,
  /** Adelanto opcional, solo sobre horas ya aprobadas al día 15. */
  adelantoPct: 0.4,
} as const;

/** `mesNumero` empieza en 1 (primer mes en el programa). */
export function vanguardiaTarifa(mesNumero: number): number {
  return mesNumero <= 1 ? VANGUARDIA.tarifaMes1 : VANGUARDIA.tarifaDesdeMes2;
}

export function vanguardiaPago(horasAprobadas: number, mesNumero: number): number {
  return redondear2(finitoNoNegativo(horasAprobadas) * vanguardiaTarifa(mesNumero));
}

/** Adelanto del 40% sobre lo ya aprobado al día 15. */
export function vanguardiaAdelanto(horasAprobadasAl15: number, mesNumero: number): number {
  return redondear2(vanguardiaPago(horasAprobadasAl15, mesNumero) * VANGUARDIA.adelantoPct);
}

function ymd(anio: number, mes: number, dia: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function ultimoDiaDelMes(anio: number, mes: number): number {
  // mes 1-12; día 0 del mes siguiente = último día de este mes.
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/**
 * Fecha de pago de un día trabajado (formato "YYYY-MM-DD").
 *  - 1 al 15  → 30 o 31 del mismo mes (último día del mes).
 *  - 16 al fin → 15 del mes siguiente.
 */
export function vanguardiaFechaPago(fechaTrabajo: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaTrabajo);
  if (!m) throw new RangeError(`Fecha inválida: ${fechaTrabajo}`);
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > ultimoDiaDelMes(anio, mes)) {
    throw new RangeError(`Fecha inexistente: ${fechaTrabajo}`);
  }
  if (dia <= 15) return ymd(anio, mes, ultimoDiaDelMes(anio, mes));
  const siguiente = mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 };
  return ymd(siguiente.anio, siguiente.mes, 15);
}

// ============================================================================
// 5 · OVERCLOCK (C2) · producción mensual, pago el día 10
// ============================================================================

export const OVERCLOCK = {
  /** Día del mes siguiente en que se liquida el mes trabajado. */
  diaPago: 10,
  /** Horas del mes anterior necesarias para pasar (o mantener) el Nivel 2. */
  umbralNivel2: 101,
  /** Nivel 1 (mes 1): 1–100 h a $2.00/h en todas las horas. */
  tarifaBase: 2.0,
  /** Nivel 1 (mes 1): desde 101 h, las primeras 100 h se pagan a $2.50/h ($250). */
  tarifaCienHoras: 2.5,
  /** Nivel 1 (mes 1): cada hora desde la 101 se paga a $3.33 (marginal). */
  tarifaMarginalTrasCien: 3.33,
  /** Horas que se pagan a tarifaCienHoras antes del marginal. */
  horasTramoCompleto: 100,
} as const;

/**
 * Mes 1 (Nivel 1): 1–100 h a $2.00/h en todas las horas. Desde 101 h, las primeras
 * 100 h se pagan a $2.50/h ($250) y cada hora adicional (desde la 101) a $3.33 (marginal).
 */
export function overclockPagoMes1(horas: number): number {
  const h = finitoNoNegativo(horas);
  if (h <= OVERCLOCK.horasTramoCompleto) return redondear2(h * OVERCLOCK.tarifaBase);
  const base = OVERCLOCK.horasTramoCompleto * OVERCLOCK.tarifaCienHoras;
  return redondear2(base + (h - OVERCLOCK.horasTramoCompleto) * OVERCLOCK.tarifaMarginalTrasCien);
}

/**
 * Nivel 2 (tarifa por tramo que aplica a todas las horas del mes):
 * 1–50 $2.00 · 51–100 $2.40 · 101+ $2.90.
 */
export function overclockTarifaNivel2(horas: number): number {
  const h = finitoNoNegativo(horas);
  if (h <= 50) return 2.0;
  if (h <= 100) return 2.4;
  return 2.9;
}

export function overclockPagoNivel2(horas: number): number {
  return redondear2(finitoNoNegativo(horas) * overclockTarifaNivel2(horas));
}

/** Nivel del mes actual según las horas cerradas del mes anterior. */
export function overclockNivel(horasMesAnterior: number): 1 | 2 {
  return finitoNoNegativo(horasMesAnterior) >= OVERCLOCK.umbralNivel2 ? 2 : 1;
}

/** Pago mensual según nivel. Nivel 2 requiere ≥101 h en el mes anterior. */
export function overclockPago(horas: number, horasMesAnterior: number): number {
  return overclockNivel(horasMesAnterior) === 2
    ? overclockPagoNivel2(horas)
    : overclockPagoMes1(horas);
}

/** `mesTrabajado` en formato "YYYY-MM". Se paga el día 10 del mes siguiente. */
export function overclockFechaPago(mesTrabajado: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(mesTrabajado);
  if (!m) throw new RangeError(`Mes inválido: ${mesTrabajado}`);
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  if (mes < 1 || mes > 12) throw new RangeError(`Mes inválido: ${mesTrabajado}`);
  const siguiente = mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 };
  return ymd(siguiente.anio, siguiente.mes, OVERCLOCK.diaPago);
}

// ============================================================================
// 6 · STRIKER (C3) · base + bonus por volumen aprobado, extracción los viernes
// ============================================================================

/**
 * Lista blanca de tareas bonus. NO se usa el flag `isBonusRate` del catálogo
 * (marca 50 tareas y generaría pérdidas). Cambiar esta lista exige editar la
 * tabla `inicia_bonus_tasks` y esta constante en el mismo cambio.
 */
export const BONUS_TASKS: readonly string[] = [
  "Pump Gas",
  "Air Filter Replacement",
  "Loading or Unloading a Vehicle",
  "Pack a Cooler",
  "Pack and Ship a Box",
  "Camping Setup & Teardown (Outdoors)",
  "Connect a Hose or Sprinkler",
  "Grilling & Barbecue",
  "Pool Maintenance",
  "Receive a Delivery at the Door",
];

const normalizarNombreTarea = (nombre: string): string =>
  nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

const BONUS_SET = new Set(BONUS_TASKS.map(normalizarNombreTarea));

export function esTareaBonus(nombre: string): boolean {
  return BONUS_SET.has(normalizarNombreTarea(nombre));
}

export type StrikerTramo = {
  /** Límite superior de horas aprobadas al mes (inclusive). */
  hastaHoras: number;
  normal: number;
  bonus: number;
};

/** Escala por volumen MENSUAL APROBADO (no por retiros). */
export const STRIKER_TRAMOS: readonly StrikerTramo[] = [
  { hastaHoras: 20, normal: 2.0, bonus: 2.75 },
  { hastaHoras: 50, normal: 2.2, bonus: 3.25 },
  { hastaHoras: Number.POSITIVE_INFINITY, normal: 2.4, bonus: 3.75 },
];

export const STRIKER_BOVEDA = {
  /** Bono +5% sobre las ganancias de tareas BONUS si hace UN solo retiro ≥ $100 en el mes. */
  porcentaje: 0.05,
  retiroMinimo: 100,
} as const;

export function strikerTramo(horasAprobadasMes: number): StrikerTramo {
  const h = finitoNoNegativo(horasAprobadasMes);
  return STRIKER_TRAMOS.find((t) => h <= t.hastaHoras) ?? STRIKER_TRAMOS[STRIKER_TRAMOS.length - 1];
}

/** Bóveda: exactamente un retiro en el mes y ese retiro es ≥ $100. */
export function strikerBovedaAplica(retirosDelMes: readonly number[]): boolean {
  return retirosDelMes.length === 1 && retirosDelMes[0] >= STRIKER_BOVEDA.retiroMinimo;
}

export type StrikerPagoInput = {
  horasNormalesAprobadas: number;
  horasBonusAprobadas: number;
  /** Retiros ya realizados en el mes (importes en USD). */
  retirosDelMes: readonly number[];
};

export type StrikerPagoResultado = {
  horasTotales: number;
  tramo: StrikerTramo;
  pagoNormal: number;
  pagoBonus: number;
  subtotal: number;
  /** Bono Bóveda: porcentaje solo sobre pagoBonus (nunca sobre horas normales). */
  bonoBoveda: number;
  bovedaAplicada: boolean;
  total: number;
};

/**
 * Pago mensual de STRIKER. El tramo se decide con el total de horas aprobadas
 * (normal + bonus). La Bóveda suma +5% SOLO sobre pagoBonus (ganancias de tareas bonus).
 */
export function strikerPago(input: StrikerPagoInput): StrikerPagoResultado {
  const normales = finitoNoNegativo(input.horasNormalesAprobadas);
  const bonus = finitoNoNegativo(input.horasBonusAprobadas);
  const horasTotales = normales + bonus;
  const tramo = strikerTramo(horasTotales);
  const pagoNormal = redondear2(normales * tramo.normal);
  const pagoBonus = redondear2(bonus * tramo.bonus);
  const subtotal = redondear2(pagoNormal + pagoBonus);
  const bovedaAplicada = strikerBovedaAplica(input.retirosDelMes);
  const bonoBoveda = bovedaAplicada ? redondear2(pagoBonus * STRIKER_BOVEDA.porcentaje) : 0;
  const total = redondear2(subtotal + bonoBoveda);
  return { horasTotales, tramo, pagoNormal, pagoBonus, subtotal, bonoBoveda, bovedaAplicada, total };
}

export type StrikerMovimiento = {
  monto: number;
  /** "validando": aún no aprobado. "aprobado": disponible para retiro. "retirado": ya cobrado. */
  estado: "validando" | "aprobado" | "retirado";
};

/**
 * Saldo dual obligatorio en UI:
 *  - enValidacion: importe pendiente de aprobación.
 *  - disponible: solo lo ya aprobado y no retirado (lo único retirable).
 */
export function strikerSaldo(movimientos: readonly StrikerMovimiento[]): {
  enValidacion: number;
  disponible: number;
} {
  let enValidacion = 0;
  let disponible = 0;
  for (const m of movimientos) {
    const monto = finitoNoNegativo(m.monto);
    if (m.estado === "validando") enValidacion += monto;
    else if (m.estado === "aprobado") disponible += monto;
  }
  return { enValidacion: redondear2(enValidacion), disponible: redondear2(disponible) };
}

/** Hora local de Venezuela como reloj de pared en UTC (para leer día y hora sin desfase). */
function relojCaracas(instante: Date): Date {
  return new Date(instante.getTime() + ZONA_OFFSET_HORAS * 3600_000);
}

function sumarDias(fecha: Date, dias: number): Date {
  return new Date(fecha.getTime() + dias * 86_400_000);
}

const fechaYmd = (d: Date): string =>
  ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());

/**
 * Corte de la solicitud: jueves 11:59 p.m. (hora de Venezuela). Cualquier momento
 * del jueves cuenta para ese corte; desde el viernes 00:00 el corte es el jueves
 * siguiente. Devuelve la fecha de corte en formato "YYYY-MM-DD".
 */
export function strikerFechaCorte(solicitudEn: Date): string {
  const w = relojCaracas(solicitudEn);
  const diaSemana = w.getUTCDay(); // 0 domingo … 4 jueves … 6 sábado
  return fechaYmd(sumarDias(w, (4 - diaSemana + 7) % 7));
}

/** Fecha de pago de una solicitud de extracción: el viernes siguiente al corte. */
export function strikerFechaPago(solicitudEn: Date): string {
  const corte = strikerFechaCorte(solicitudEn);
  const [a, m, d] = corte.split("-").map(Number);
  return fechaYmd(sumarDias(new Date(Date.UTC(a, m - 1, d)), 1));
}

// ============================================================================
// 7 · Textos legales compartidos (términos, FAQ y chat leen de aquí)
// ============================================================================

export const TEXTO_PAGO = {
  VANGUARDIA:
    "Pago quincenal con una quincena de desfase: lo trabajado del 1 al 15 se paga el 30 o 31 del mismo mes; " +
    "lo trabajado del 16 al 30/31 se paga el 15 del mes siguiente. Adelanto opcional del 40% solo sobre horas " +
    "ya aprobadas al día 15; el resto se completa en la fecha de pago regular.",
  OVERCLOCK:
    "Pago mensual el día 10 de cada mes, liquidado a un único titular de billetera. Hasta 3 cuentas por persona " +
    "contribuyen a la misma meta de horas.",
  STRIKER:
    "Extracción bajo demanda: puedes solicitarla cualquier día hasta el corte del jueves 11:59 p.m. (hora de " +
    "Venezuela) y se paga el viernes. Solo se retira lo aprobado (saldo DISPONIBLE).",
} as const;

export const TEXTO_ACOMPANANTE =
  "En tareas de 2 o más personas (por ejemplo «Teach me / Repeat» o sociales), el acompañante NO necesita cuenta " +
  "propia y no se le paga aparte. Solo se paga la cuenta del colaborador titular que graba y sube el video.";

export const TEXTO_DURACION_CLIP =
  "La prueba de calibración de cámara dura 60 segundos y se hace antes de enviar el comodato. " +
  "Las grabaciones de tareas tienen una duración de clip de 25 minutos.";

/** Ciclo unificado por camino (para comparar en la UI). */
export const CICLO_PAGO: Record<Camino, string> = {
  VANGUARDIA: "Quincenal (días 15 y 30/31, con una quincena de desfase)",
  OVERCLOCK: "Mensual (día 10)",
  STRIKER: "Bajo demanda (corte jueves 11:59 p.m., pago viernes)",
};

// ============================================================================
// LAB 3D · ruta del robot (assignPath) y headmount legendario
// Solo para el laboratorio /lab-3d. NO reemplaza caminoRecomendado(), que es
// el que usa el flujo ?v=2 en producción.
// ============================================================================

export type HeadmountLab = "comodato" | "compra" | "propio";

/** Comodato solo en OVERCLOCK y desde 51 h/mes (rangos del lab: ≤50 / 51–100 / 101+). */
export const COMODATO_MIN_HORAS = 51;

export type AssignPathInput = {
  headmount: HeadmountLab;
  /** Horas mensuales estimadas (número ya representativo del rango elegido). */
  horas: number;
  /** ¿Planea grabar cocinar? */
  cocinar: boolean;
  /**
   * Cuentas por persona/equipo. VANGUARDIA y STRIKER son de 1 cuenta; con 2–3
   * cuentas la ruta es OVERCLOCK. Opcional: sin dato, no aplica esta regla.
   */
  cuentas?: 1 | "2-3";
  /** Solo se pregunta cuando headmount === 'propio' y horas en 51–100. */
  prioridad?: "seguro" | "bonus";
};

/**
 * Precedencia estricta (la primera regla que coincida gana):
 *  1. comodato                          → OVERCLOCK exclusivo, solo desde 51 h
 *                                         (por debajo devuelve null: no disponible)
 *  2. cuentas === '2-3'                 → OVERCLOCK
 *  3. horas ≥ 101                       → OVERCLOCK
 *  4. cocinar (y < 101 h)               → VANGUARDIA
 *  5. compra (≤ 100 h, sin cocinar)     → STRIKER
 *  6. propio: ≤ 50 h                    → VANGUARDIA
 *             51–100 h                  → STRIKER si prioridad 'bonus',
 *                                         VANGUARDIA si 'seguro'
 * Devuelve null si: comodato por debajo de 51 h, o propio 51–100 h sin prioridad.
 */
export function assignPath(input: AssignPathInput): Camino | null {
  const h = finitoNoNegativo(input.horas);
  if (input.headmount === "comodato") return h >= COMODATO_MIN_HORAS ? "OVERCLOCK" : null;
  if (input.cuentas === "2-3") return "OVERCLOCK";
  if (h >= 101) return "OVERCLOCK";
  if (input.cocinar) return "VANGUARDIA";
  if (input.headmount === "compra") return "STRIKER";
  // headmount === 'propio'
  if (h <= 50) return "VANGUARDIA";
  if (input.prioridad === undefined) return null;
  return input.prioridad === "bonus" ? "STRIKER" : "VANGUARDIA";
}

/** Bono único por Equipamiento Legendario (headmount comprado con código). */
export const HEADMOUNT_LEGENDARIO = {
  bonoUsd: 20,
  /** Horas aprobadas en un mismo mes calendario para disparar el bono. */
  horasMinimasMes: 50,
} as const;

/**
 * Bono único +$20 USD: la primera vez que un código legendario suma ≥ 50 h
 * aprobadas en un mismo mes calendario. Una sola vez por código.
 * `horasAprobadasPorMes` usa claves "YYYY-MM". No se conecta a pagos todavía.
 */
export function bonoLegendarioElegible(input: {
  esLegendario: boolean;
  yaCobrado: boolean;
  horasAprobadasPorMes: Readonly<Record<string, number>>;
}): { monto: number; mes: string | null } {
  if (!input.esLegendario || input.yaCobrado) return { monto: 0, mes: null };
  const meses = Object.keys(input.horasAprobadasPorMes).sort();
  const primero = meses.find(
    (m) => finitoNoNegativo(input.horasAprobadasPorMes[m]) >= HEADMOUNT_LEGENDARIO.horasMinimasMes,
  );
  if (!primero) return { monto: 0, mes: null };
  return { monto: HEADMOUNT_LEGENDARIO.bonoUsd, mes: primero };
}
