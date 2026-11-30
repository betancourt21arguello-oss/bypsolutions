import type { AjusteManual, DiaMes, EodSemanaDia } from "../types";

/**
 * ============================================================================
 * CONCILIACIÓN DEL MES: EmpowerLink + Tier 2 + Ajuste manual + EoD
 * ============================================================================
 *
 * El problema que resuelve:
 *
 *   El panel EoD mostraba el resumen MENSUAL que Minute calcula por su cuenta
 *   (61.0h aprobadas / 62.8h total). Ese número no incluye Tier 2, no incluye
 *   el ajuste manual y no habla de la misma ventana que el mes de EmpowerLink,
 *   así que no cuadraba con lo que el agente realmente tenía aprobado.
 *
 * La regla de oro:
 *
 *   CADA DÍA SE CUENTA UNA SOLA VEZ. Se toma lo aprobado de EmpowerLink y se
 *   le suma únicamente la DIFERENCIA que el EoD declara y EmpowerLink todavía
 *   no captura (EoD − Tier 1 visible). Nunca se suman las dos fuentes completas,
 *   que es lo que infla el total cuando ambas ya coinciden.
 *
 * Separación de fuentes (crítica):
 *
 *   - El EoD de Minute describe SOLO el trabajo Tier 1 (videos de Minute).
 *   - Tier 2 vive en otro cliente (Train Them AI) y no aparece en el EoD.
 *   - Por eso el "pendiente de sincronizar" se mide contra la producción
 *     Tier 1 del día, nunca contra el total Tier 1 + Tier 2. Si se comparara
 *     contra el total, un día con 3h Tier 2 parecería ya capturado por Minute.
 *
 * Saldos que devuelve:
 *
 *   confirmado      = aprobadoEmpowerLink (T1 + T2) + ajuste manual
 *   enQc            = horas en QC de EmpowerLink (T1 + T2)
 *   porSincronizar  = horas declaradas en el EoD que EmpowerLink aún no captura
 *   totalEsperado   = confirmado + enQc + porSincronizar
 *
 * `totalEsperado` es el techo realista del mes: lo confirmado, más lo que está
 * en revisión, más lo que el agente ya declaró y se sincronizará solo. Se
 * muestra aparte para que nadie lo confunda con dinero ya aprobado.
 */

/** Tolerancia en horas (3 min). Por debajo de esto las fuentes se consideran iguales. */
export const EPS = 0.05;

/** Tope de cordura: ninguna jornada real supera 24h. */
const MAX_HORAS_DIA = 24;

export const redondear2 = (n: number): number => Math.round(n * 100) / 100;

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

const clamp = (n: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, n));

/** Fecha 'YYYY-MM-DD' en la zona de Caracas (la misma del EoD y de daily_podio). */
export function fechaCaracas(ahora: Date = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Caracas",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const partes: Record<string, string> = {};
  for (const p of fmt.formatToParts(ahora)) partes[p.type] = p.value;
  return `${partes.year}-${partes.month}-${partes.day}`;
}

/** Rango completo del mes calendario actual en Caracas. */
export function mesCaracas(ahora: Date = new Date()): {
  mes: string;
  desde: string;
  hasta: string;
  hoy: string;
} {
  const hoy = fechaCaracas(ahora);
  const mes = hoy.slice(0, 7);
  return { mes, desde: `${mes}-01`, hasta: ultimoDiaMes(mes), hoy };
}

/** Último día del mes 'YYYY-MM'. */
export function ultimoDiaMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate(); // m (1-based) + día 0 = fin de mes
  return `${mes}-${String(total).padStart(2, "0")}`;
}

/** Todas las fechas 'YYYY-MM-DD' del mes. */
export function diasDelMes(mes: string): string[] {
  const [y, m] = mes.split("-").map(Number);
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from(
    { length: total },
    (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`
  );
}

const aUTC = (fecha: string): number => {
  const [y, m, d] = fecha.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
};

/** Días de calendario entre dos fechas 'YYYY-MM-DD' (b − a). */
export function diasEntreFechas(a: string, b: string): number {
  return Math.round((aUTC(b) - aUTC(a)) / 86_400_000);
}

export type EstadoDiaConciliacion =
  | "empowerlink"
  | "empowerlink_parcial"
  | "eod"
  | "vacio"
  | "futuro";

export interface DiaConciliacion {
  fecha: string;
  estado: EstadoDiaConciliacion;
  /** Producción Tier 1 (lo que el EoD debería reflejar). */
  t1Producidas: number;
  /** Aprobadas Tier 1. */
  t1Aprobadas: number;
  /** QC pendiente Tier 1. */
  t1Qc: number;
  /** Aprobadas Tier 2 (no las cubre el EoD). */
  t2Aprobadas: number;
  /** QC pendiente Tier 2. */
  t2Qc: number;
  /** Horas válidas declaradas en el EoD (grabadas − rechazadas). */
  eodValidas: number;
  /** Parte de `eodValidas` que EmpowerLink (Tier 1) todavía no captura. */
  porSincronizar: number;
  /**
   * Diferencia positiva del EoD en un día YA CERRADO con fila de EmpowerLink.
   * NO se suma: en días históricos manda EmpowerLink. Se reporta para auditar.
   */
  diferenciaHistorica: number;
  /** Aprobadas efectivas del día: T1 + T2 + pendiente de sincronizar. */
  aprobadasEfectivas: number;
  /** Techo del día: aprobadas + QC + pendiente de sincronizar. */
  totalEsperado: number;
}

export interface ConciliacionMes {
  mes: string;
  desde: string;
  hasta: string;
  hoy: string;
  filas: DiaConciliacion[];

  /** Aprobadas de EmpowerLink (T1 + T2), confirmadas. */
  aprobadoEl: number;
  aprobadoT1: number;
  aprobadoT2: number;
  /** Horas en QC de EmpowerLink (T1 + T2). */
  enQc: number;
  /** QC pendiente Tier 1 (residual por día, se suma). */
  enQcT1: number;
  /**
   * QC pendiente Tier 2: `pending_hours` es un SALDO acumulado, así que se
   * toma el último valor vigente del mes, no la suma de los días.
   */
  enQcT2: number;
  /** Horas del EoD que EmpowerLink todavía no captura. */
  porSincronizar: number;
  /**
   * Diferencias del EoD en días ya cerrados que NO se suman porque EmpowerLink
   * ya tiene dato: se muestran como alerta de auditoría.
   */
  diferenciasHistoricas: number;
  /** Ajuste manual del mes (horas, con signo). */
  manual: number;
  manualConcepto: string | null;
  /** Aprobadas confirmadas + ajuste manual. */
  confirmado: number;
  /** confirmado + enQc + porSincronizar. */
  totalEsperado: number;

  meta: number;
  pctConfirmado: number;
  pctEsperado: number;

  diasTranscurridos: number;
  diasConEl: number;
  diasConEod: number;
  diasParciales: number;
  diasSinDato: number;
  diasFuturos: number;
  ultimaFechaEl: string | null;
  ultimaFechaEod: string | null;

  /**
   * false cuando hay días sin dato o la fuente está atrasada: el total sigue
   * siendo el mejor cálculo disponible, pero no debe presentarse como cerrado.
   */
  consolidado: boolean;
  alertas: string[];
}

export interface EntradaConciliacion {
  /** 'YYYY-MM' del mes a conciliar. */
  mes: string;
  /** 'YYYY-MM-DD' de hoy en Caracas (para separar días futuros). */
  hoy: string;
  /** Días de EmpowerLink/Tier 2 del mes (`member.diasMes`). */
  dias: DiaMes[];
  /** Días del EoD del mes (`get_podio_eod_semana` con rango mensual). */
  eod: EodSemanaDia[];
  /**
   * Inicio de la ventana en la que el EoD puede aportar horas nuevas aunque
   * EmpowerLink ya tenga fila (normalmente el domingo de la semana en curso).
   * Antes de esa fecha, un día con fila de EmpowerLink es histórico: manda
   * EmpowerLink y la diferencia solo se audita.
   */
  desdeProvisional?: string;
  manual?: AjusteManual | null;
  /**
   * Total aprobado Tier 1 del mes según get_podio_mes(). Si viene, SUSTITUYE
   * la suma diaria de Tier 1 (no se suma aparte): así la conciliación usa el
   * mismo total mensual que el pago y no pierde correcciones retroactivas
   * (días con horas aprobadas sin producción, p. ej. Nov 5 de Luis).
   */
  t1AprobadoMes?: number | null;
  meta: number;
}

/**
 * Construye el libro mayor del mes. Función pura: no toca red ni estado.
 */
export function conciliarMes(entrada: EntradaConciliacion): ConciliacionMes {
  const { mes, hoy, manual, meta } = entrada;
  const desde = `${mes}-01`;
  const hasta = ultimoDiaMes(mes);

  const porFechaEl = new Map<string, DiaMes>();
  for (const d of entrada.dias || []) {
    if (!d || !d.fecha) continue;
    porFechaEl.set(String(d.fecha).slice(0, 10), d);
  }

  const porFechaEod = new Map<string, EodSemanaDia>();
  for (const d of entrada.eod || []) {
    if (!d || !d.fecha) continue;
    porFechaEod.set(String(d.fecha).slice(0, 10), d);
  }

  // Sin ventana explícita, solo HOY puede aportar una diferencia sobre un día
  // con fila de EmpowerLink. Los días sin fila siempre aportan su EoD.
  const desdeProvisional = entrada.desdeProvisional || hoy;
  const filas: DiaConciliacion[] = [];
  for (const fecha of diasDelMes(mes)) {
    const esFuturo = fecha > hoy;
    const d = porFechaEl.get(fecha);
    const e = porFechaEod.get(fecha);

    const t1Producidas = d?.tieneT1 ? clamp(num(d.t1Producidas), 0, MAX_HORAS_DIA) : 0;
    const t1Aprobadas = d?.tieneT1
      ? clamp(
          d.t1Aprobadas != null
            ? num(d.t1Aprobadas)
            : Math.max(0, t1Producidas - num(d.t1Qc)),
          0,
          MAX_HORAS_DIA
        )
      : 0;
    const t1Qc = d?.tieneT1 ? clamp(num(d.t1Qc), 0, MAX_HORAS_DIA) : 0;
    const t2Aprobadas = d?.tieneT2 ? clamp(num(d.t2Aprobadas), 0, MAX_HORAS_DIA) : 0;
    const t2Qc = d?.tieneT2 ? Math.max(0, num(d.t2Qc)) : 0;
    const eodValidas = clamp(num(e?.validas), 0, MAX_HORAS_DIA);

    // La diferencia solo existe cuando el EoD declara MÁS que lo que
    // EmpowerLink ya muestra del Tier 1. Si EmpowerLink va adelante (o igual),
    // no hay nada pendiente: sumar ahí duplicaría horas.
    //
    // Ventana: solo desde `desdeProvisional` (la semana en curso) se permite
    // añadir diferencias sobre días que YA tienen fila de EmpowerLink. En días
    // cerrados manda EmpowerLink; el exceso se audita pero no se suma, porque
    // el EoD histórico suele arrastrar diferencias de criterio/redondeo.
    const excesoEod = eodValidas > t1Producidas + EPS ? eodValidas - t1Producidas : 0;
    const esProvisional = fecha >= desdeProvisional;
    const porSincronizar = esFuturo
      ? 0
      : d?.tieneT1
      ? esProvisional
        ? excesoEod
        : 0
      : eodValidas;
    const diferenciaHistorica =
      !esFuturo && d?.tieneT1 && !esProvisional ? excesoEod : 0;

    const aprobadasEfectivas = t1Aprobadas + t2Aprobadas + porSincronizar;
    // El QC Tier 2 es un saldo acumulado: se añade UNA vez al total del mes,
    // no por día. Aquí el día solo lleva su QC Tier 1 (residual diario).
    const totalEsperadoDia = aprobadasEfectivas + t1Qc;

    const estado: EstadoDiaConciliacion = esFuturo
      ? "futuro"
      : !d?.tieneT1 && porSincronizar <= EPS
      ? "vacio"
      : !d?.tieneT1
      ? "eod"
      : porSincronizar > EPS
      ? "empowerlink_parcial"
      : "empowerlink";

    filas.push({
      fecha,
      estado,
      t1Producidas: redondear2(t1Producidas),
      t1Aprobadas: redondear2(t1Aprobadas),
      t1Qc: redondear2(t1Qc),
      t2Aprobadas: redondear2(t2Aprobadas),
      t2Qc: redondear2(t2Qc),
      eodValidas: redondear2(eodValidas),
      porSincronizar: redondear2(porSincronizar),
      diferenciaHistorica: redondear2(diferenciaHistorica),
      aprobadasEfectivas: redondear2(aprobadasEfectivas),
      totalEsperado: redondear2(totalEsperadoDia),
    });
  }

  const pasadas = filas.filter((f) => f.estado !== "futuro");
  const suma = (fn: (f: DiaConciliacion) => number) =>
    pasadas.reduce((acc, f) => acc + fn(f), 0);

  const aprobadoT2 = redondear2(suma((f) => f.t2Aprobadas));
  // El total mensual de get_podio_mes() manda sobre la suma diaria: incluye
  // correcciones retroactivas que el detalle por día no puede reconstruir.
  // Se usa como SUSTITUTO, nunca como suma adicional.
  const aprobadoT1 =
    entrada.t1AprobadoMes != null && Number.isFinite(Number(entrada.t1AprobadoMes))
      ? redondear2(Math.max(0, num(entrada.t1AprobadoMes)))
      : redondear2(suma((f) => f.t1Aprobadas));
  const aprobadoEl = redondear2(aprobadoT1 + aprobadoT2);
  const enQcT1 = redondear2(suma((f) => f.t1Qc));
  // Último saldo Tier 2 vigente del mes (no la suma de los días).
  const qcT2Vigente = redondear2(
    [...(entrada.dias || [])]
      .filter((d) => d?.tieneT2 && String(d.fecha).startsWith(mes) && String(d.fecha).slice(0, 10) <= hoy)
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
      .slice(-1)[0]?.t2Qc ?? 0
  );
  const enQcT2 = Math.max(0, qcT2Vigente);
  const enQc = redondear2(enQcT1 + enQcT2);
  const porSincronizar = redondear2(suma((f) => f.porSincronizar));
  const diferenciasHistoricas = redondear2(suma((f) => f.diferenciaHistorica));
  const manualHoras = redondear2(num(manual?.ajuste_manual_monto));
  const confirmado = redondear2(aprobadoEl + manualHoras);
  const totalEsperado = redondear2(confirmado + enQc + porSincronizar);

  const diasConEl = pasadas.filter((f) => f.estado !== "eod" && f.estado !== "vacio").length;
  const diasConEod = pasadas.filter((f) => f.eodValidas > EPS).length;
  const diasParciales = pasadas.filter((f) => f.porSincronizar > EPS).length;
  const diasSinDato = pasadas.filter((f) => f.estado === "vacio").length;
  const diasFuturos = filas.length - pasadas.length;

  const ultimaFechaEl =
    pasadas
      .filter((f) => f.estado === "empowerlink" || f.estado === "empowerlink_parcial")
      .reduce<string | null>((acc, f) => (acc === null || f.fecha > acc ? f.fecha : acc), null) ??
    null;
  const ultimaFechaEod =
    pasadas.reduce<string | null>(
      (acc, f) => (f.eodValidas > EPS && (acc === null || f.fecha > acc) ? f.fecha : acc),
      null
    ) ?? null;

  const alertas: string[] = [];
  if (diasParciales > 0) {
    alertas.push(
      `${diasParciales} día(s) con ${porSincronizar.toFixed(1)}h declaradas en el EoD que EmpowerLink aún no captura.`
    );
  }
  if (diasSinDato > 0) {
    alertas.push(
      `${diasSinDato} día(s) sin datos en ninguna fuente. No se cuentan como 0.`
    );
  }
  if (diferenciasHistoricas > EPS) {
    alertas.push(
      `${diferenciasHistoricas.toFixed(1)}h del EoD en días ya cerrados difieren de EmpowerLink; se usa el dato de EmpowerLink.`
    );
  }
  if (ultimaFechaEl && diasEntreFechas(ultimaFechaEl, hoy) >= 2) {
    alertas.push(`EmpowerLink no reporta desde el ${ultimaFechaEl}.`);
  }
  if (ultimaFechaEod && diasEntreFechas(ultimaFechaEod, hoy) >= 2) {
    alertas.push(`El EoD no reporta desde el ${ultimaFechaEod}.`);
  }
  if (manual && manualHoras !== 0) {
    alertas.push(
      `Incluye ajuste manual de ${manualHoras > 0 ? "+" : ""}${manualHoras.toFixed(1)}h${
        manual.ajuste_manual_concepto ? ` (${manual.ajuste_manual_concepto})` : ""
      }.`
    );
  }

  return {
    mes,
    desde,
    hasta,
    hoy,
    filas,
    aprobadoEl,
    aprobadoT1,
    aprobadoT2,
    enQc,
    enQcT1,
    enQcT2,
    porSincronizar,
    diferenciasHistoricas,
    manual: manualHoras,
    manualConcepto: manual?.ajuste_manual_concepto ?? null,
    confirmado,
    totalEsperado,
    meta: Math.max(0, num(meta)),
    pctConfirmado: meta > 0 ? clamp((confirmado / num(meta)) * 100, 0, 100) : 0,
    pctEsperado: meta > 0 ? clamp((totalEsperado / num(meta)) * 100, 0, 100) : 0,
    diasTranscurridos: pasadas.length,
    diasConEl,
    diasConEod,
    diasParciales,
    diasSinDato,
    diasFuturos,
    ultimaFechaEl,
    ultimaFechaEod,
    consolidado:
      diasSinDato === 0 &&
      diasParciales === 0 &&
      !(ultimaFechaEl && diasEntreFechas(ultimaFechaEl, hoy) >= 2),
    alertas,
  };
}
