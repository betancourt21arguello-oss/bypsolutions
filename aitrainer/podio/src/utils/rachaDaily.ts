import {
  CalidadFicha,
  DiaMes,
  DiaRacha,
  EquipoMember,
  MemberTier,
  PodioDiaRow,
  PodioMesRow,
  PodioSemanalRow,
  QcInfo,
  RachaInfo,
  SemanaRacha,
} from "../types";
import { META_MENSUAL_HORAS } from "./tarifas";
import {
  claveCaracas,
  diasEntre,
  fechaLarga,
  normalizarNombre,
  partesCaracas,
  sumarDias,
  ventanaSemana,
  META_DIARIA_HORAS,
  META_SEMANAL_HORAS,
  SEMANAS_EVALUADAS,
  VERDES_META_MES,
} from "./racha";

/**
 * ============================================================================
 * RACHA SOBRE HORAS DIARIAS (daily_podio) — reemplaza a racha.ts
 * ============================================================================
 * Por qué este módulo existe y no se "arregla" racha.ts:
 *
 *   racha.ts mide sobre `horas_aprobadas` de equipo_snapshot, que es el
 *   ACUMULADO DEL MES tomado por un exportador que corre ~01:13 hora Caracas.
 *   De ahí salen tres bugs que no se arreglan sumando mejor:
 *
 *   1. Una corrección de QC baja el acumulado (ej. Wendy 46.4 → 40.5 el 22/09).
 *      La racha vieja calculaba `Math.max(0, acc(hoy) - acc(ayer))` y ese -5.9
 *      se convertía en 0: el día aparecía como "no produjo" cuando en realidad
 *      hubo producción que luego fue corregida. Con daily_podio la fila ES el
 *      día, así que no hay diferencias que puedan dar negativo.
 *
 *   2. El snapshot de la 01:13 pertenece al día anterior. Comparar el valor de
 *      "hoy" (aún en curso) contra el de "ayer" (cerrado a la 1:13) mezcla dos
 *      días distintos. Con horas diarias cada fecha habla de sí misma.
 *
 *   3. La RPC vieja recortaba con CURRENT_DATE (fecha UTC del servidor). Cerca
 *      de medianoche esa fecha es un día distinta a la de Caracas. Aquí toda la
 *      aritmética es con claves 'YYYY-MM-DD' ya en zona Caracas.
 *
 * La meta de 25h/semana NO cambia (es contractual y define la tarifa). Lo que
 * cambia es que ahora se puede mostrar el desglose: cuántas están aprobadas y
 * cuántas en QC. Con la opción B eso es todo lo que hace falta para que el
 * tablero deje de ser 100% rojo por un motivo que ya no es visible.
 * ============================================================================
 */

/** Filas pedidas a get_podio_daily. 60 días alcanza para 6 semanas + margen. */
export const DIAS_HISTORIAL_DAILY = 60;

/** Un día del agente, ya normalizado a número. */
interface DiaDaily {
  fecha: string;
  /** Producción del día (lo que se PAGA). */
  horas: number;
  /** QC pendiente de ese día. */
  qc: number;
  esProvisional: boolean;
  /** Origen: 'tier_1' (equipo_empowerlink), 'tier_2' (equipo_tier2_daily) o
   * 'tier_0' (TTAI New Codes: aceptadas del día). */
  fuente?: 'tier_1' | 'tier_2' | 'tier_0';
  /**
   * Horas APROBADAS del día, cuando la fila viene verificada contra la RPC.
   * null en las filas anteriores al backfill: ahí el QC sigue saliendo del
   * snapshot y no hay desglose aprobada/producida.
   */
  aprobadas: number | null;
  /**
   * Desglose por fuente. El EoD de Minute solo cubre Tier 1, así que la
   * conciliación diaria necesita saber cuánto de cada día es Tier 1 y cuánto
   * Tier 2. Sin esto, un día con 3h Tier 2 parecería "ya capturado" aunque
   * EmpowerLink (Minute) siga en 0h.
   */
  t1Horas: number;
  t1Aprobadas: number;
  /** Aprobadas solo de filas que SÍ traen desglose verificado. */
  t1AprobadasVerificadas: number;
  /** Cuántas filas Tier 1 trajeron `horas_aprobadas_dia`. */
  t1FilasVerificadas: number;
  t1Qc: number;
  /** Filas Tier 1 del día. Un día con fila en 0h es un 0 real, no un hueco. */
  t1Filas: number;
  t2Horas: number;
  t2Aprobadas: number;
  t2Qc: number;
  t2Filas: number;
  /** Tier 0 (TTAI New Codes): lo aceptado del día ya es "aprobado". */
  t0Horas: number;
  t0Aprobadas: number;
  t0Qc: number;
  t0Filas: number;
}

/** Serie de un agente: días con dato + índice fecha→día. */
interface SerieDaily {
  dias: DiaDaily[];
  porFecha: Map<string, DiaDaily>;
}

const num = (v: unknown): number => {
  // El portal entrega horas como texto con coma decimal ("25,9"). parseFloat
  // corta en la coma y devolvia 25, perdiendo 0.9h en silencio.
  const texto = typeof v === "string" && /^\s*-?\d+,\d+\s*$/.test(v) ? v.replace(",", ".") : v;
  const n = typeof texto === "number" ? texto : parseFloat(String(texto ?? ""));
  return Number.isFinite(n) ? n : 0;
};

/** 'YYYY-MM' de una clave de fecha. */
const mesDe = (key: string): string => key.slice(0, 7);

/**
 * Nombre comparable entre las dos fuentes. Se re-exporta porque el cruce
 * daily_podio ↔ equipo_empowerlink depende de él y los tests lo necesitan para
 * armar las claves del índice.
 */
export { normalizarNombre };

/**
 * Agrupa las filas de daily_podio por agente normalizado.
 * La clave es el nombre normalizado porque daily_podio y equipo_empowerlink no
 * siempre escriben el nombre igual (tildes, dobles espacios).
 */
export function indexarDaily(filas: PodioDiaRow[]): Map<string, SerieDaily> {
  const porAgente = new Map<string, Map<string, DiaDaily>>();
  const filasVistas = new Set<string>();

  for (const fila of filas || []) {
    if (!fila || !fila.nombre || !fila.fecha) continue;
    const nombre = normalizarNombre(fila.nombre);
    // Postgres devuelve 'YYYY-MM-DD' para date; algunos clientes lo pasan como
    // 'YYYY-MM-DDTHH:mm:ss'. Nos quedamos con la parte de la fecha.
    const fecha = String(fila.fecha).slice(0, 10);
    const esT2 = fila.fuente === "tier_2";
    const esT0 = fila.fuente === "tier_0";
    // Blindaje anti-duplicados de última línea: la misma fila no puede
    // aportar dos veces al mismo día. Tier 2 se identifica por correo+fecha;
    // Tier 1 y Tier 0 por nombre+fecha (una jornada por persona, sin importar
    // la fuente). Si la fuente repite el día, se ignora la segunda fila.
    const claveFila = esT2
      ? `t2|${String(fila.email || "").trim().toLowerCase() || nombre}|${fecha}`
      : esT0
      ? `t0|${nombre}|${fecha}`
      : `t1|${nombre}|${fecha}`;
    if (filasVistas.has(claveFila)) continue;
    filasVistas.add(claveFila);
    let serie = porAgente.get(nombre);
    if (!serie) {
      serie = new Map<string, DiaDaily>();
      porAgente.set(nombre, serie);
    }
    const existente = serie.get(fecha);
    const horasNuevas = num(fila.horas_del_dia);
    const aprobadasNueva =
      fila.horas_aprobadas_dia != null ? num(fila.horas_aprobadas_dia) : horasNuevas;
    const qcNueva = num(fila.qc_efectivo);
    const tieneDesglose = !esT2 && !esT0 && fila.horas_aprobadas_dia != null;
    if (existente) {
      // Múltiples fuentes pueden tener filas para el mismo día (ej. Tier 1
      // de equipo_empowerlink + Tier 2 de la API TTAI). Se SUMAN en vez de
      // sobrescribir, porque el usuario espera que ambas fuentes contribuyan
      // al total del agente. El desglose t1/t2 se acumula por separado para la
      // conciliación con el EoD (que solo cubre Tier 1).
      const aprobadasExistente = existente.aprobadas ?? existente.horas;
      serie.set(fecha, {
        fecha,
        horas: existente.horas + horasNuevas,
        qc: Math.max(existente.qc, qcNueva),
        esProvisional: existente.esProvisional || !!fila.es_provisional,
        fuente: existente.fuente || fila.fuente,
        aprobadas: aprobadasExistente + aprobadasNueva,
        t1Horas: existente.t1Horas + (esT2 || esT0 ? 0 : horasNuevas),
        t1Aprobadas: existente.t1Aprobadas + (esT2 || esT0 ? 0 : aprobadasNueva),
        t1AprobadasVerificadas:
          existente.t1AprobadasVerificadas +
          (tieneDesglose ? num(fila.horas_aprobadas_dia) : 0),
        t1FilasVerificadas: existente.t1FilasVerificadas + (tieneDesglose ? 1 : 0),
        // El QC es un saldo del día, no una suma de deltas: se queda el mayor.
        t1Qc: esT2 || esT0 ? existente.t1Qc : Math.max(existente.t1Qc, qcNueva),
        t1Filas: existente.t1Filas + (esT2 || esT0 ? 0 : 1),
        t2Horas: existente.t2Horas + (esT2 ? horasNuevas : 0),
        t2Aprobadas: existente.t2Aprobadas + (esT2 ? aprobadasNueva : 0),
        // En Tier 2 `pending_hours` es un SALDO acumulado por contribuyente,
        // no un delta diario. Se suma entre correos del mismo día (cada uno es
        // su propio saldo), pero NUNCA se suma entre fechas: el mes usa el
        // último saldo vigente (ver construirDiasMesMap / conciliacion.ts).
        t2Qc: existente.t2Qc + (esT2 ? qcNueva : 0),
        t2Filas: existente.t2Filas + (esT2 ? 1 : 0),
        t0Horas: existente.t0Horas + (esT0 ? horasNuevas : 0),
        t0Aprobadas: existente.t0Aprobadas + (esT0 ? aprobadasNueva : 0),
        t0Qc: existente.t0Qc + (esT0 ? qcNueva : 0),
        t0Filas: existente.t0Filas + (esT0 ? 1 : 0),
      });
    } else {
      serie.set(fecha, {
        fecha,
        horas: horasNuevas,
        qc: qcNueva,
        esProvisional: !!fila.es_provisional,
        fuente: fila.fuente,
        aprobadas: fila.horas_aprobadas_dia == null ? null : num(fila.horas_aprobadas_dia),
        t1Horas: esT2 || esT0 ? 0 : horasNuevas,
        t1Aprobadas: esT2 || esT0 ? 0 : aprobadasNueva,
        t1AprobadasVerificadas: tieneDesglose ? num(fila.horas_aprobadas_dia) : 0,
        t1FilasVerificadas: tieneDesglose ? 1 : 0,
        t1Qc: esT2 || esT0 ? 0 : qcNueva,
        t1Filas: esT2 || esT0 ? 0 : 1,
        t2Horas: esT2 ? horasNuevas : 0,
        t2Aprobadas: esT2 ? aprobadasNueva : 0,
        t2Qc: esT2 ? qcNueva : 0,
        t2Filas: esT2 ? 1 : 0,
        t0Horas: esT0 ? horasNuevas : 0,
        t0Aprobadas: esT0 ? aprobadasNueva : 0,
        t0Qc: esT0 ? qcNueva : 0,
        t0Filas: esT0 ? 1 : 0,
      });
    }
  }

  const salida = new Map<string, SerieDaily>();
  porAgente.forEach((serie, nombre) => {
    const dias = Array.from(serie.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
    salida.set(nombre, { dias, porFecha: new Map(dias.map((d) => [d.fecha, d])) });
  });
  return salida;
}

/**
 * Una semana ya CERRADA de podio_semanal, indexada por nombre de agente.
 *
 * La clave es el domingo de CIERRE: es la PK de la tabla y lo que la UI usa
 * para pintar la racha. Se guardan también `fecha_inicio`/`fecha_fin` tal como
 * las escribió el rollup, para no volver a derivar la ventana de 8 días.
 */
interface SemanaCerrada {
  semana: string;
  fechaInicio: string;
  fechaFin: string;
  producidas: number;
  aprobadas: number;
  /** `null` = sin dato de QC, que NO es lo mismo que cero. */
  qc: number | null;
  diasConProduccion: number;
  mejorDia: number | null;
  mejorFecha: string | null;
}

/** Serie semanal de un agente: semanas cerradas + índice semana→fila. */
interface SerieSemanal {
  semanas: SemanaCerrada[];
  porSemana: Map<string, SemanaCerrada>;
}

/**
 * Agrupa las filas de podio_semanal por agente normalizado, de la semana más
 * reciente a la más antigua.
 *
 * `normalizarNombre` porque daily_podio, podio_semanal y equipo_empowerlink no
 * siempre escriben el nombre igual (tildes, dobles espacios). Sin esto, un
 * agente caería al cálculo diario y su semana oficial se perdería.
 */
export function indexarSemanal(
  filas: PodioSemanalRow[]
): Map<string, SerieSemanal> {
  const porAgente = new Map<string, Map<string, SemanaCerrada>>();

  for (const fila of filas || []) {
    if (!fila || !fila.nombre || !fila.semana) continue;
    const nombre = normalizarNombre(fila.nombre);
    const semana = String(fila.semana).slice(0, 10);
    let serie = porAgente.get(nombre);
    if (!serie) {
      serie = new Map<string, SemanaCerrada>();
      porAgente.set(nombre, serie);
    }
    serie.set(semana, {
      semana,
      fechaInicio: String(fila.fecha_inicio || "").slice(0, 10),
      fechaFin: String(fila.fecha_fin || "").slice(0, 10),
      producidas: num(fila.horas_producidas),
      aprobadas: num(fila.horas_aprobadas),
      qc: fila.horas_en_espera_qc == null ? null : num(fila.horas_en_espera_qc),
      diasConProduccion: num(fila.dias_con_produccion),
      mejorDia: fila.mejor_dia == null ? null : num(fila.mejor_dia),
      mejorFecha: fila.mejor_fecha ? String(fila.mejor_fecha).slice(0, 10) : null,
    });
  }

  const salida = new Map<string, SerieSemanal>();
  porAgente.forEach((serie, nombre) => {
    // De la más reciente a la más antigua: es el orden en que se pinta la
    // racha y en el que se cuentan las semanas consecutivas.
    const semanas = Array.from(serie.values()).sort((a, b) =>
      b.semana.localeCompare(a.semana)
    );
    salida.set(nombre, { semanas, porSemana: new Map(semanas.map((s) => [s.semana, s])) });
  });
  return salida;
}

/**
 * Una semana de racha ya cerrada, en el formato de la UI.
 *
 * `desdeTabla` deja claro de dónde sale el número: si es false, la semana se
 * reconstruyó con las horas diarias (porque el rollup todavía no la escribió)
 * y conviene saberlo al auditar.
 */
export function _filaDesdeTabla(
  fila: SemanaCerrada,
  hoy: string
): SemanaRacha {
  return {
    inicio: fila.fechaInicio,
    fin: fila.fechaFin,
    horas: fila.aprobadas,
    producidas: fila.producidas,
    cumple: Math.max(fila.aprobadas, fila.producidas) >= META_SEMANAL_HORAS,
    evaluable: true,
    preliminar: false,
    porDeltas: false,
    // El mes es el de la semana de CIERRE, que es como se cuentan los verdes
    // del mes: la semana que cierra el 27/09 cuenta para septiembre.
    esDelMes: mesDe(fila.semana) === mesDe(hoy),
    desdeTabla: true,
    horasAprobadas: fila.aprobadas,
    qc: fila.qc,
    diasConProduccion: fila.diasConProduccion,
    mejorDia: fila.mejorDia,
    mejorFecha: fila.mejorFecha,
  };
}

/** Índice de los totales del mes, por nombre normalizado. */
export function indexarMes(filas: PodioMesRow[]): Map<string, PodioMesRow> {
  const salida = new Map<string, PodioMesRow>();
  for (const fila of filas || []) {
    if (!fila || !fila.nombre) continue;
    salida.set(normalizarNombre(fila.nombre), {
      ...fila,
      horas_mes: num(fila.horas_mes),
      horas_qc: num(fila.horas_qc),
      dias_produccion: num(fila.dias_produccion),
    });
  }
  return salida;
}

/**
 * Horas de un día según las fuentes que su tier puede usar:
 *   Tier 1 → solo t1 (daily_podio / equipo_empowerlink)
 *   Tier 2 → t1 + t2 (equipo_tier2_daily)
 *   Tier 0 → t1 + t0 (TTAI New Codes aceptadas)
 */
function horasDelDia(dia: DiaDaily, incluirT2: boolean, incluirT0: boolean): number {
  return dia.t1Horas + (incluirT2 ? dia.t2Horas : 0) + (incluirT0 ? dia.t0Horas : 0);
}

/** QC del día que le corresponde al tier (Tier 2 usa el saldo combinado). */
function qcDelDia(dia: DiaDaily, incluirT2: boolean): number {
  return incluirT2 ? dia.qc : dia.t1Qc;
}

/**
 * Suma de horas de una ventana de fechas INCLUSIVE.
 * Devuelve null si la ventana tiene días sin dato: antes que mostrar un total
 * incompleto como si fuera real, la semana queda `evaluable: false` y la racha
 * no se castiga. Es el mismo criterio de "no romper sin evidencia" que usaba
 * racha.ts, pero acá la ausencia de datos es real (el exportador no corrió).
 *
 * `aprobadas` se suma por separado de la producción porque JUGAN DISTINTOS
 * papeles: la producción es la que se PAGA y la que mide la meta de 25h, y las
 * aprobadas son lo que el agente termina cobrando. Cuando un día no está
 * verificado (`aprobadas === null`) se usa la producción como mejor estimación.
 *
 * `qc` NO se suma: en_espera_qc es el SALDO pendiente de aprobación, y el mismo
 * saldo se repite en días consecutivos (Brandy: 11.7 el 25 y el 26). Sumarlo
 * contaría esas horas dos veces. Se devuelve el último valor > 0 de la ventana,
 * que es el saldo vigente. Bug real, detectado al contrastar con producción.
 */
function sumarVentana(
  serie: SerieDaily | undefined,
  desde: string,
  hasta: string,
  incluirT2 = false,
  incluirT0 = false
): { horas: number; aprobadas: number; qc: number } | null {
  if (!serie) return null;
  let horas = 0;
  let aprobadas = 0;
  let qc = 0;
  const total = diasEntre(desde, hasta) + 1;
  for (let i = 0; i < total; i++) {
    const dia = serie.porFecha.get(sumarDias(desde, i));
    // Día sin fila: el exportador no corrió ese día (o el agente no tuvo
    // actividad). Se trata como 0h en vez de anular toda la semana. La UI
    // distingue los días sin datos con `sinDatos: true` en la rejilla, así que
    // el usuario sigue viendo qué días tienen dato y cuáles no.
    if (!dia) continue;
    // Horas del día según las fuentes que el tier puede usar (ver
    // construirRachaDailyMap): Tier 1 solo t1; Tier 2 t1+t2; Tier 0 t1+t0.
    horas +=
      dia.t1Horas + (incluirT2 ? dia.t2Horas : 0) + (incluirT0 ? dia.t0Horas : 0);
    // Aprobadas EFECTIVAS: con desglose verificado se usa el dato; sin él se
    // deriva producción − QC (no se asume que todo lo producido está aprobado).
    // Así la rejilla, el encabezado de la semana y el libro del mes cuadran.
    const t1 =
      dia.t1FilasVerificadas > 0
        ? dia.t1AprobadasVerificadas
        : Math.max(0, dia.t1Horas - dia.t1Qc);
    aprobadas +=
      t1 +
      (incluirT2 && dia.t2Filas > 0 ? dia.t2Aprobadas : 0) +
      (incluirT0 && dia.t0Filas > 0 ? dia.t0Aprobadas : 0);
    if (dia.qc > 0) qc = dia.qc; // último saldo, no suma
  }
  return { horas, aprobadas, qc };
}

/**
 * Una semana de racha medida sobre las horas del día. SOLO se usa de respaldo:
 * cuando la semana está en podio_semanal manda esa fila (ver computeRachaDaily).
 *
 * `evaluable` es false cuando faltan días en la serie: no se afirma nada que
 * los datos no sostengan.
 *
 * Devuelve producción y aprobadas por separado porque JUGAN DISTINTOS papeles:
 * la producción se PAGA y mide la meta de 25h; las aprobadas son lo que el
 * agente termina cobrando.
 */
function medirSemana(
  serie: SerieDaily | undefined,
  inicio: string,
  fin: string,
  hoy: string,
  incluirT2 = false,
  incluirT0 = false
): { horas: number; aprobadas: number; qc: number; evaluable: boolean; esDelMes: boolean } {
  const esDelMes = mesDe(fin) === mesDe(hoy);
  const completa = sumarVentana(serie, inicio, fin, incluirT2, incluirT0);
  if (completa) return { ...completa, evaluable: true, esDelMes };

  // La semana en curso tiene días futuros que todavía no existen. Se mide solo
  // hasta hoy; si tampoco hay datos de los días que YA pasaron, no es evaluable.
  if (fin > hoy) {
    const hastaHoy = sumarVentana(serie, inicio, hoy, incluirT2, incluirT0);
    if (hastaHoy) return { ...hastaHoy, evaluable: true, esDelMes };
  }
  return { horas: 0, aprobadas: 0, qc: 0, evaluable: false, esDelMes };
}

/**
 * Días consecutivos con producción, contando hacia atrás desde hoy.
 * Se detiene en el primer día sin producción. Si HOY todavía no tiene fila (el
 * exportador corre después de medianoche), se arranca en ayer para no romper
 * una racha que el propio retraso del exportador cortaría.
 *
 * Los días PROVISIONALES tampoco cortan la cadena al final. El exportador marca
 * la fila del día en curso con es_provisional=true mientras la jornada sigue
 * corriendo: hoy puede figurar con 0h simplemente porque todavía nadie cerró su
 * producción. Romper la racha con eso sería un falso negativo (verificado en
 * producción: el 26/09 la fila de todo el equipo venía provisional con 0h y
 * dejaba a los 123 agentes con rachaDias=0).
 */
function rachaDiaria(
  serie: SerieDaily | undefined,
  hoy: string,
  incluirT2 = false,
  incluirT0 = false
): number {
  if (!serie) return 0;

  // El ancla es el último día con dato CONFIRMADO. Si hoy falta o es
  // provisional, se retrocede hasta el anterior confirmado.
  let cursor = hoy;
  const hoyRow = serie.porFecha.get(hoy);
  if (!hoyRow || hoyRow.esProvisional) {
    cursor = sumarDias(hoy, -1);
    // Tope de 3 intentos: más allá ya no es "el exportador va atrasado", es que
    // no hay datos y no se puede afirmar nada.
    for (let i = 0; i < 3; i++) {
      const d = serie.porFecha.get(cursor);
      if (d && !d.esProvisional) break;
      cursor = sumarDias(cursor, -1);
    }
  }

  let cuenta = 0;
  // Tope de 60 días: más que eso no es "racha", es un dato que no existe.
  for (let i = 0; i < 60; i++) {
    const dia = serie.porFecha.get(cursor);
    if (!dia || horasDelDia(dia, incluirT2, incluirT0) <= 0) break;
    cuenta++;
    cursor = sumarDias(cursor, -1);
  }
  return cuenta;
}

/**
 * Calcula la racha de UN agente.
 *
 * @param member   fila de equipo_empowerlink (solo nombre + valor vivo de respaldo)
 * @param serie    días de daily_podio del agente, ya indexados
 * @param semanal  semanas YA CERRADAS de podio_semanal (fuente de verdad)
 * @param mes      totales del mes de get_podio_mes (puede ser undefined)
 * @param horasRechazadas  horas no_aprobadas de equipo_empowerlink
 * @param calidad  ficha de empowerlink_calidad (aviso_cliente, etc.)
 * @param ahora    instante de referencia (inyectable para tests)
 */
export function computeRachaDaily(
  member: Pick<EquipoMember, "nombre" | "horas_aprobadas" | "prev_month" | "no_aprobadas" | "tier"> | null | undefined,
  serie: SerieDaily | undefined,
  semanal: SerieSemanal | undefined,
  mes: PodioMesRow | undefined,
  horasRechazadas: number,
  calidad: CalidadFicha | null,
  ahora: Date = new Date()
): RachaInfo {
  const semana = ventanaSemana(ahora);
  const hoy = claveCaracas(ahora);
  const horaLocal = partesCaracas(ahora).hh;

  // LA SEMANA VA DE DOMINGO A DOMINGO: 8 DÍAS, no 7.
  //
  // `ventanaSemana` ya devuelve el domingo de apertura (20:01) y el de cierre
  // (20:00). Antes esta función hacía `semana.inicio + 1` y arrancaba en LUNES,
  // lo que descartaba el domingo de apertura. Ese día cuenta en DOS semanas
  // (cierra una y abre la siguiente) y es lo que hace cuadrar los totales con
  // el portal: ventana dom→dom 5 de 5 coinciden, lun→dom 1 de 5.
  //
  // Consecuencia medida (semana 2026-09-27): se perdían 1.85h de Brandy y
  // 12.6h de Diosmary, y la semana cerraba con 0 verdes de 106 personas en vez
  // de 2. Como la tarifa depende del verde, eso era dinero.
  const semanaInicio = semana.inicio;
  const semanaFin = semana.fin;
  // Fuentes por tier: Tier 2 suma Tier 2; Tier 0 suma New Codes (tier_0)
  // además de sus horas normales; Tier 1 solo Tier 1.
  const incluirT2 = member?.tier === 2;
  const incluirT0 = member?.tier === 0;

  const actual = medirSemana(serie, semanaInicio, semanaFin, hoy, incluirT2, incluirT0);

  // LA META DE 25h SE MIDE SOBRE HORAS APROBADAS.
  //
  // La racha se calcula sobre las horas APROBADAS de la semana, igual que el
  // pago (ver utils/horas.ts): el agente cumple la meta con lo que termina
  // cobrando, no con lo que produjo y está en QC. Así la racha y el pago usan
  // el mismo número, y un agente con ≥25h aprobadas cierra en verde aunque parte
  // de su producción aún esté pendiente de QC.
  //
  // Antes se medía sobre producción (`horas_del_dia`), lo que dejaba fuera de
  // la racha a quienes tenían ≥25h aprobadas pero <25h producidas (caso real:
  // Florimenda).
  //
  // `horasSemana` conserva el nombre histórico y ahora vale las horas aprobadas
  // de la semana (con respaldo a producción cuando la fila no está verificada).
  // `horasSemanaAprobadas` vale lo mismo y se muestra para el desglose.
  const horasSemana = actual.aprobadas;
  const horasSemanaAprobadas = actual.aprobadas;
  const qcSemana = actual.qc;

  // --- Semanas cerradas (cadena de racha) -----------------------------------
  // FUENTE DE VERDAD: podio_semanal. El rollup ya calculó cada semana cerrada
  // con la ventana de 8 días y con la suma correcta de QC, así que se usa su
  // fila tal cual.
  //
  // Solo si una semana NO está en la tabla (el rollup todavía no la escribió, o
  // la RPC no se pudo leer) se reconstruye con las horas diarias, sobre la
  // MISMA ventana de 8 días. Ese respaldo existe porque daily_podio arranca el
  // 2026-08-15 y la tabla solo tiene semanas desde el 2026-08-16.
  const semanasCerradas: RachaInfo["semanasCerradas"] = [];
  for (let i = 1; i <= SEMANAS_EVALUADAS; i++) {
    // 8 días de ventana, 7 de paso: las semanas consecutivas se solapan en el
    // domingo, igual que en podio_semanal.
    const inicio = sumarDias(semanaInicio, -7 * i);
    const fin = sumarDias(inicio, 7);
    const claveSemana = fin; // la tabla indexa por domingo de CIERRE

    const oficial = semanal?.porSemana.get(claveSemana);
    if (oficial) {
      let producidas = oficial.producidas;
      // Si la tabla oficial no llega a la meta en producidas, verificar con
      // daily_podio por si el rollup no capturó toda la producción (export
      // incompleto). Así una semana con ≥25h en daily_podio cuenta como verde
      // aunque horas_producidas en podio_semanal venga baja o a cero.
      if (producidas < META_SEMANAL_HORAS) {
        const m = medirSemana(serie, inicio, fin, hoy, incluirT2, incluirT0);
        if (m.evaluable && m.horas > producidas) {
          producidas = m.horas;
        }
      }
      semanasCerradas.push({
        inicio: oficial.fechaInicio,
        fin: oficial.fechaFin,
        horas: oficial.aprobadas,
        producidas,
        cumple: Math.max(oficial.aprobadas, producidas) >= META_SEMANAL_HORAS,
        evaluable: true,
        preliminar: false,
        porDeltas: false,
        esDelMes: mesDe(oficial.semana) === mesDe(hoy),
        desdeTabla: true,
        horasAprobadas: oficial.aprobadas,
        qc: oficial.qc,
        diasConProduccion: oficial.diasConProduccion,
        mejorDia: oficial.mejorDia,
        mejorFecha: oficial.mejorFecha,
      });
      continue;
    }

    const m = medirSemana(serie, inicio, fin, hoy, incluirT2, incluirT0);
    semanasCerradas.push({
      inicio,
      fin,
      horas: m.aprobadas,
      producidas: m.horas,
      cumple: m.evaluable && Math.max(m.aprobadas, m.horas) >= META_SEMANAL_HORAS,
      evaluable: m.evaluable,
      preliminar: false,
      porDeltas: false,
      esDelMes: m.esDelMes,
      desdeTabla: false,
      horasAprobadas: m.evaluable ? m.aprobadas : null,
      qc: m.evaluable ? m.qc : null,
    });
  }

  let semanasEnRacha = 0;
  for (const s of semanasCerradas) {
    if (!s.evaluable || !s.cumple) break;
    semanasEnRacha++;
  }
  const historialSuficiente = semanasCerradas.some((s) => s.evaluable);
  const enRacha = semanasEnRacha >= 1;

  // --- Rejilla de 8 días de la semana en curso ------------------------------
  // Son 8 porque la ventana va de domingo a domingo: el día de apertura y el de
  // cierre son el mismo calendario. Antes eran 7 (lunes→domingo) y la rejilla no
  // cuadraba con el contador de `RangoSemana`, que ya usaba la ventana real.
  const DIAS_VENTANA = 8;
  const dias: DiaRacha[] = [];
  for (let i = 0; i < DIAS_VENTANA; i++) {
    const fecha = sumarDias(semanaInicio, i);
    if (fecha > hoy) {
      dias.push({ fecha, horas: 0, qc: 0, esHoy: false, esFuturo: true });
      continue;
    }
    const dia = serie?.porFecha.get(fecha);
    const t1Efectivas = dia
      ? dia.t1FilasVerificadas > 0
        ? dia.t1AprobadasVerificadas
        : Math.max(0, dia.t1Horas - dia.t1Qc)
      : 0;
    const t2Efectivas =
      dia && incluirT2 && dia.t2Filas > 0 ? dia.t2Aprobadas : 0;
    const t0Efectivas =
      dia && incluirT0 && dia.t0Filas > 0 ? dia.t0Aprobadas : 0;
    dias.push({
      fecha,
      // Sin fila = el exportador no corrió ese día. Se marca sinDatos para que
      // la UI no lo pinte como un 0 que parece "no produjo nada".
      horas: dia ? horasDelDia(dia, incluirT2, incluirT0) : 0,
      aprobadas: t1Efectivas + t2Efectivas + t0Efectivas,
      // La rejilla muestra APROBADAS, no producidas. El EoD solo se compara
      // contra Tier 1 (`producidasT1`) para no esconder horas sin capturar.
      aprobadasT1: t1Efectivas,
      producidasT1: dia ? dia.t1Horas : 0,
      qc: dia ? qcDelDia(dia, incluirT2) : 0,
      esHoy: fecha === hoy,
      esFuturo: false,
      sinDatos: !dia,
    });
  }
  const horasHoy = dias.find((d) => d.esHoy)?.horas ?? 0;

  // --- Ritmo ---------------------------------------------------------------
  // Todo sobre la ventana de 8 días. `diasTranscurridos` se topa en 8 (no en 7)
  // para que el promedio diario no se infle artificialmente el primer día.
  const diasTranscurridos = Math.max(
    1,
    Math.min(DIAS_VENTANA, diasEntre(semanaInicio, hoy) + 1)
  );
  const diasRestantes = Math.max(0, diasEntre(hoy, semanaFin));
  const faltanSemana = Math.max(0, META_SEMANAL_HORAS - horasSemana);
  const quedaHoy = horaLocal < 20 ? 1 : 0;
  const diasUtiles = Math.max(1, diasRestantes + quedaHoy);
  const ritmoNecesario = faltanSemana > 0 ? faltanSemana / diasUtiles : 0;
  const promedioDiario = horasSemana / diasTranscurridos;
  const objetivoHoy =
    faltanSemana > 0 ? Math.min(faltanSemana, Math.max(META_DIARIA_HORAS, ritmoNecesario)) : 0;

  // --- Verdes del mes ------------------------------------------------------
  // Cuentan las semanas cerradas cuyo DOMINGO DE CIERRE cae en el mes actual.
  // `esDelMes` ya se calcula así (incluso para las filas de la tabla), así que
  // la semana que cierra el 27/09 suma para septiembre y no para octubre.
  const semanasMes = semanasCerradas.filter((s) => s.esDelMes && s.evaluable);
  const verdes = Math.min(VERDES_META_MES, semanasMes.filter((s) => s.cumple).length);

  // --- QC ------------------------------------------------------------------
  const qcUltima = (serie?.dias || [])
    .filter((d) => d.qc > 0)
    .reduce<string | null>((acc, d) => (acc === null || d.fecha > acc ? d.fecha : acc), null);
  // "Desactualizado" = el último reporte de QC tiene más de un día. Con un
  // exportador diario, un QC de hace 2+ días significa que el dato no está
  // llegando, no que el agente no tenga nada en QC.
  const qcInfo: QcInfo = {
    horasSemana: qcSemana,
    ultimaFecha: qcUltima,
    desactualizado: qcUltima !== null && diasEntre(qcUltima, hoy) > 1,
  };

  // --- Horas del mes -------------------------------------------------------
  // La PAGA del mes se calcula sobre horas PRODUCIDAS (`horas_del_dia`), que es
  // la misma base de la planilla (scripts/export_planilla_pago.mjs) y el total
  // que muestra el ranking de EmpowerLink. Las horas aprobadas del mes se
  // reportan aparte en `horasMesAprobadas` para el desglose.
  //
  // NO usar `horas_aprobadas_mes` como base del pago: la serie de aprobadas del
  // portal está fechada por día de APROBACIÓN, no de producción. Al inicio del
  // mes incluye aprobaciones de trabajo del mes anterior (Dennych: 17.6h
  // aprobadas el 01/11 por trabajo del 31/10), lo que infla el mes corriente.
  // Si no hay fila de mes, se cae al acumulado vivo de equipo_empowerlink
  // (horas_aprobadas − prev_month), que es el único respaldo disponible.
  const horasMes = mes
    ? mes.horas_mes
    : horasNetas(member?.horas_aprobadas, member?.prev_month);

  // --- Desglose del mes verificado -------------------------------------------
  // producidas = aprobadas + en espera de QC + rechazadas.
  //
  // `get_podio_mes.horas_qc` es produccion - aprobadas por dia, asi que cuenta
  // las horas RECHAZADAS como si siguieran esperando a QC (Luis Diaz: 38.9h
  // "esperando QC" cuando 25.9h ya estaban rechazadas y solo ~13h esperaban).
  // Lo que de verdad espera es lo que no esta aprobado NI rechazado. Solo se
  // recalcula con el mes verificado; sin verificar se deja el valor de la RPC.
  const desgloseVerificado =
    mes && mes.verificado === true && mes.horas_aprobadas_mes != null
      ? {
          enEsperaQc: Math.max(
            0,
            Math.round((mes.horas_mes - num(mes.horas_aprobadas_mes) - horasRechazadas) * 100) / 100
          ),
        }
      : null;

  // --- Semana en curso: producción + QC ------------------------------------
  // La meta se cumple con lo PRODUCIDO (arriba). Sumar el QC solo cambia el
  // número cuando la producción va justa, y en ese caso lo que queda por
  // aprobar es exactamente lo que impide que el agente lo cobre, así que se
  // mantiene visible en `horasSemanaAprobadas` y en el bloque ámbar de la UI.
  // Con la racha medida sobre horas APROBADAS, alcanzar 25h aprobadas ya es
  // verde consolidado: no existe el estado "pendiente de QC" para la racha.
  // `cumpleProyectado` indica que la semana aún no llega a 25h aprobadas pero
  // el QC pendiente la llevaría al verde.
  const cumpleProyectado =
    horasSemana < META_SEMANAL_HORAS &&
    horasSemana + qcSemana >= META_SEMANAL_HORAS;
  const rachaPendienteAprobacion = false;

  const estadoSemana: RachaInfo["estadoSemana"] = enRacha || cumpleProyectado
    ? "racha"
    : historialSuficiente
    ? "sin-racha"
    : "sin-datos";

  // --- Historial de rachas pasadas ------------------------------------------
  // Se arma con las semanas cerradas ya resueltas (de la tabla cuando existe,
  // del cálculo diario cuando no) y se antepone la semana EN CURSO, que va
  // marcada como tal para que la UI no la cuente como un cierre.
  //
  // Va de la más reciente a la más antigua, que es como se lee una racha.
  const historial: SemanaRacha[] = [
    {
      inicio: semanaInicio,
      fin: semanaFin,
      horas: horasSemana,
      cumple: horasSemana >= META_SEMANAL_HORAS,
      evaluable: actual.evaluable,
      preliminar: true,
      porDeltas: false,
      esDelMes: mesDe(semanaFin) === mesDe(hoy),
      desdeTabla: false,
      horasAprobadas: horasSemanaAprobadas,
      qc: qcSemana,
    },
    ...semanasCerradas,
  ];

  // Mejor racha = la secuencia más larga de verdes CONSECUTIVOS en todo el
  // historial. Se cuenta de la más reciente a la más antigua (el mismo orden del
  // array) reiniciando en cada semana no verde o no evaluable.
  let mejorRacha = 0;
  let cuenta = 0;
  for (const s of historial) {
    if (!s.evaluable || !s.cumple) {
      cuenta = 0;
      continue;
    }
    cuenta++;
    if (cuenta > mejorRacha) mejorRacha = cuenta;
  }

  // Solo las semanas CERRADAS cuentan para el resumen: la semana en curso se
  // incompleta hasta el domingo y contarla inflaría el porcentaje.
  const cerradas = historial.slice(1);
  const totalEvaluadas = cerradas.filter((s) => s.evaluable).length;
  const totalVerdes = cerradas.filter((s) => s.evaluable && s.cumple).length;
  const pctCumplimiento =
    totalEvaluadas > 0 ? Math.round((totalVerdes / totalEvaluadas) * 100) : 0;

  return {
    enRacha,
    semanasEnRacha,
    historialSuficiente,
    estadoSemana,
    semana,
    horasSemana,
    horasSemanaAprobadas,
    metaSemanal: META_SEMANAL_HORAS,
    faltanSemana,
    pctSemana: Math.min(100, (horasSemana / META_SEMANAL_HORAS) * 100),
    evaluableSemana: actual.evaluable,
    horasHoy,
    metaDiaria: META_DIARIA_HORAS,
    promedioDiario,
    ritmoNecesario,
    objetivoHoy,
    diasTranscurridos,
    diasRestantes,
    requiereFinDeSemana: faltanSemana > 0 && ritmoNecesario > META_DIARIA_HORAS,
    dias,
    rachaDias: rachaDiaria(serie, hoy, incluirT2, incluirT0),
    qc: qcInfo,
    horasRechazadas,
    calidad,
    horasMesQc: desgloseVerificado ? desgloseVerificado.enEsperaQc : mes?.horas_qc ?? 0,
    horasMesProducidas: mes ? mes.horas_mes : null,
    horasMesAprobadas: mes?.horas_aprobadas_mes ?? null,
    verificado: mes?.verificado === true,
    cumpleProyectado,
    rachaPendienteAprobacion,
    horasSemanaProyectado: horasSemana + qcSemana,
    verdes,
    verdesMeta: VERDES_META_MES,
    semanasCerradas,
    semanasMes,
    historial,
    mejorRacha,
    totalVerdes,
    totalEvaluadas,
    pctCumplimiento,
    horasMes,
    mesConDatos: !!mes,
    metaMensual: META_MENSUAL_HORAS,
    metaMensualAlcanzada: horasMes >= META_MENSUAL_HORAS,
    cierraTexto: `Cierra el ${fechaLarga(semana.fin)} a las 8:00 pm`,
  };
}

/** horas_aprobadas − prev_month: el método de respaldo para las horas del mes. */
function horasNetas(horas: string | null | undefined, prevMonth: string | null | undefined): number {
  const h = parseFloat(horas || "0");
  const base = Number.isFinite(h) ? h : 0;
  const prev = parseFloat(prevMonth || "0");
  return prev > 0 ? Math.max(0, base - prev) : base;
}

/**
 * Horas rechazadas (no aprobadas) del MES CORRIENTE por agente, calculadas
 * sobre daily_podio: para cada día verificado del mes,
 * rechazadas_del_día = horas_del_dia − horas_aprobadas_dia.
 * Solo se suman días con `horas_aprobadas_dia` definido (filas verificadas
 * contra la RPC), para no afirmar rechazados donde solo hay producción sin
 * desglose. Devuelve 0 si no hay días verificados del mes para ese agente.
 * Esto reemplaza al `no_aprobadas` acumulado de equipo_empowerlink, que es
 * histórico general y no pertenece al mes en curso.
 */
export function horasRechazadasMes(
  filas: PodioDiaRow[],
  nombre: string,
  mesCorrente: string
): number {
  const clave = normalizarNombre(nombre);
  let total = 0;
  for (const fila of filas || []) {
    if (!fila || !fila.nombre || !fila.fecha) continue;
    if (String(fila.fecha).slice(0, 7) !== mesCorrente) continue;
    if (normalizarNombre(fila.nombre) !== clave) continue;
    if (fila.horas_aprobadas_dia == null) continue;
    const producidas = num(fila.horas_del_dia);
    const aprobadas = num(fila.horas_aprobadas_dia);
    total += Math.max(0, producidas - aprobadas);
  }
  return total;
}

/**
 * Mes corriente a partir de la última fila diaria (misma lógica que App.tsx):
 * 'YYYY-MM' de la fecha más reciente, o el mes actual si no hay filas.
 */
export function mesCorrenteDeFilas(filas: PodioDiaRow[]): string {
  if (filas.length === 0) {
    const a = new Date();
    return `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}`;
  }
  const ordenado = [...filas].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return ordenado[0].fecha.slice(0, 7);
}

/**
 * Racha de todos los miembros, indexada por el nombre EXACTO que viene en
 * equipo_empowerlink (el que usan las URLs del podio).
 */
export function construirRachaDailyMap(
  members: EquipoMember[],
  filas: PodioDiaRow[],
  mesRows: PodioMesRow[],
  semanalRows: PodioSemanalRow[] = [],
  calidadMap: Map<string, CalidadFicha> = new Map(),
  ahora: Date = new Date()
): Map<string, RachaInfo> {
  const series = indexarDaily(filas);
  const semanas = indexarSemanal(semanalRows);
  const meses = indexarMes(mesRows);
  const mapa = new Map<string, RachaInfo>();
  const mesCorrente = mesCorrenteDeFilas(filas);

  // La racha se mide sobre la serie completa y `computeRachaDaily` elige las
  // fuentes según el tier del miembro (incluirT2 / incluirT0):
  // - Tier 1: solo t1 (daily_podio; su columna `fuente` puede ser tier_1,
  //   empowerlink_ranking o empowerlink_rpc — todas son Tier 1).
  // - Tier 2: t1 + t2 (TTAI Tier 2), sumadas por fecha.
  // - Tier 0: t1 + t0 (TTAI New Codes aceptadas); nunca t2.
  // Antes aquí se filtraba por `d.fuente === "tier_1"`, pero daily_podio trae
  // 'empowerlink_ranking' / 'empowerlink_rpc', así que esa serie quedaba vacía
  // y los Tier 1 salían con 0h de racha.

  for (const m of members || []) {
    const clave = normalizarNombre(m.nombre);
    const serie = series.get(clave);

    // Horas rechazadas del mes corriente: solo las filas Tier 1 traen
    // desglose producidas/aprobadas (las Tier 2 y Tier 0 no tienen QC aquí).
    const filasT1 = (filas || []).filter(
      (f) => f.fuente !== "tier_2" && f.fuente !== "tier_0"
    );
    const horasRechazadas = horasRechazadasMes(filasT1, m.nombre, mesCorrente);
    const calidad = calidadMap.get(m.nombre) ?? calidadMap.get(clave) ?? null;
    mapa.set(
      m.nombre,
      computeRachaDaily(m, serie, semanas.get(clave), meses.get(clave), horasRechazadas, calidad, ahora)
    );
  }
  return mapa;
}

/**
 * Días del mes corriente por agente, con el desglose Tier 1 / Tier 2.
 *
 * Es la entrada del libro mayor de conciliación (`utils/conciliacion.ts`). La
 * clave es el nombre EXACTO del roster (el mismo que usa la ficha del podio).
 *
 * Regla de fuentes:
 *  - Tier 1 puro: solo componentes Tier 1.
 *  - Tier 2 (o fusionado): Tier 1 + Tier 2, pero SIEMPRE separados, porque el
 *    EoD de Minute solo describe el trabajo Tier 1.
 */
export function construirDiasMesMap(
  members: EquipoMember[],
  filas: PodioDiaRow[],
  mes: string = mesCorrenteDeFilas(filas)
): Map<string, DiaMes[]> {
  const series = indexarDaily(filas);
  const salida = new Map<string, DiaMes[]>();

  for (const m of members || []) {
    const clave = normalizarNombre(m.nombre);
    const serie = series.get(clave);
    const dias: DiaMes[] = [];
    const usarT2 = m.tier === 2;
    const usarT0 = m.tier === 0;

    for (const d of serie?.dias ?? []) {
      if (mesDe(d.fecha) !== mes) continue;
      const tieneT1 = d.t1Filas > 0;
      const tieneT2 = usarT2 && d.t2Filas > 0;
      const tieneT0 = usarT0 && d.t0Filas > 0;

      // Un miembro Tier 1 no debe heredar horas Tier 2 de un homónimo.
      const t1Producidas = tieneT1 ? d.t1Horas : 0;
      const t1Qc = tieneT1 ? d.t1Qc : 0;
      // Aprobadas Tier 1: si la fila trae desglose verificado se usa ese dato;
      // si el scraper no lo trae (ranking), se deriva producción − QC. Antes se
      // asumía que todo lo producido estaba aprobado, lo que inflaba el mes y
      // contradecía el "en QC" del propio EmpowerLink.
      const t1Aprobadas = !tieneT1
        ? 0
        : d.t1FilasVerificadas > 0
        ? d.t1AprobadasVerificadas
        : Math.max(0, t1Producidas - t1Qc);
      const t2Aprobadas = tieneT2 ? d.t2Aprobadas : 0;
      const t2Qc = tieneT2 ? d.t2Qc : 0;
      const t2Producidas = tieneT2 ? d.t2Horas : 0;
      // Tier 0: New Codes solo suman lo ACEPTADO (t0Horas = t0Aprobadas).
      const t0Aprobadas = tieneT0 ? d.t0Aprobadas : 0;
      const t0Pendientes = tieneT0 ? d.t0Qc : 0;

      dias.push({
        fecha: d.fecha,
        t1Producidas,
        t1Aprobadas: tieneT1 ? t1Aprobadas : null,
        t1Qc,
        t2Aprobadas,
        t2Qc,
        t0Aprobadas,
        t0Pendientes,
        producidas: t1Producidas + t2Producidas + t0Aprobadas,
        aprobadas: t1Aprobadas + t2Aprobadas + t0Aprobadas,
        qc: t1Qc + t2Qc,
        tieneT1,
        tieneT2,
        tieneT0,
      });
    }

    dias.sort((a, b) => a.fecha.localeCompare(b.fecha));
    salida.set(m.nombre, dias);
  }

  return salida;
}

/** Frase corta y accionable, ahora con el desglose de QC. */
export function fraseRacha(
  racha: RachaInfo | null | undefined,
  tier: MemberTier = 1
): string {
  if (!racha) return "Racha en evaluación: aún no hay historial suficiente.";
  if (tier === 0) {
    return "Tier 0 · tarifa plana: todas las horas del mes se pagan a $2.00/h. La racha no cambia la tarifa.";
  }
  if (racha.estadoSemana === "sin-datos") {
    return "Racha en evaluación: se activa al cerrar la primera semana con 25h.";
  }

  // El QC se anuncia siempre que haya horas pendientes. Si el dato está viejo
  // se dice hasta cuándo llegó, para que el 0 no parezca "no trabajaste".
  const qc = racha.qc.horasSemana;
  let sufijoQc = "";
  if (qc > 0) {
    sufijoQc = racha.qc.desactualizado
      ? ` Tienes ${qc.toFixed(1)}h en QC; el último reporte es del ${racha.qc.ultimaFecha}.`
      : ` Tienes ${qc.toFixed(1)}h esperando aprobación de QC.`;
  } else if (racha.qc.desactualizado) {
    sufijoQc = ` El QC se actualizó por última vez el ${racha.qc.ultimaFecha}.`;
  }

  // Cuando el mes está verificado contra la RPC de EmpowerLink se puede
  // separar lo aprobado de lo pendiente del MES, que es el número que le
  // importa a quien cobra. Antes solo se podía ver el QC de la semana.
  // El desglose cuadra con EmpowerLink: producidas = aprobadas + en espera de QC
  // + rechazadas. `horasMes` es la base del PAGO y ahora vale la producción
  // real del mes; `horasMesAprobadas` es el desglose de lo aprobado.
  if (racha.verificado && racha.horasMesAprobadas !== null) {
    const producidas = racha.horasMesProducidas ?? racha.horasMes;
    sufijoQc =
      ` Mes actual: ${producidas.toFixed(1)}h producidas, ` +
      `${(racha.horasMesAprobadas as number).toFixed(1)}h aprobadas, ` +
      `${racha.horasMesQc.toFixed(1)}h en espera de QC, ` +
      `${racha.horasRechazadas.toFixed(1)}h rechazadas.`;
  }

  // La racha de la semana en curso se concede sumando el QC pendiente. Se dice
  // explicitamente que esta pendiente de aprobacion, para que nadie confunda
  // este verde con uno ya consolidado.
  if (racha.rachaPendienteAprobacion) {
    return (
      `Racha en curso: ${racha.horasSemana.toFixed(1)}h aprobadas + ` +
      `${racha.qc.horasSemana.toFixed(1)}h en QC = ` +
      `${(racha.horasSemana + racha.qc.horasSemana).toFixed(1)}h. ` +
      `Ya alcanzas las 25h, pero ${(racha.horasSemanaAprobadas ?? 0).toFixed(1)}h siguen sin aprobar: ` +
      `se confirman cuando QC las valide.${sufijoQc}`
    );
  }
  if (racha.enRacha) {
    const semanas = `${racha.semanasEnRacha} semana${racha.semanasEnRacha === 1 ? "" : "s"}`;
    // La racha NO sube la tarifa: es reconocimiento visual. El premium depende
    // del tramo del mes, que es distinto en Tier 1 (100h) y Tier 2 (51h/81h/101h).
    const tarifa =
      tier === 2
        ? "la tarifa Tier 2 se recalcula por tramos (51h, 81h y 101h)"
        : "la tarifa sube a $2.50/h al llegar a 100h";
    return `Racha activa (${semanas} verde${racha.semanasEnRacha === 1 ? "" : "s"}). Mantén 25h semanales; la racha pinta la semana en verde y suma al mes, y ${tarifa}.${sufijoQc}`;
  }
  if (racha.faltanSemana <= 0) {
    return `Sumaste 25h esta semana: cierra verde el domingo a las 8:00 pm.${sufijoQc}`;
  }
  // El caso que motivó el cambio: con 25h inalcanzables y QC invisible, el
  // tablero era 100% rojo sin explicación. Ahora se nombra la causa real: no
  // es que falte producción, es que parte de la que hubo está sin aprobar.
  if (racha.cumpleProyectado) {
    return `Sin racha: te faltan ${racha.faltanSemana.toFixed(1)}h aprobadas, pero con tu QC pendiente la semana cerraría en verde.${sufijoQc}`;
  }
  const tarifaSinRacha =
    tier === 2
      ? "La tarifa Tier 2 se recalcula por tramos del mes, no por la racha."
      : "El $2.50/h depende de las 100h del mes, no de la racha.";
  return `Sin racha: faltan ${racha.faltanSemana.toFixed(1)}h para cerrar la semana en verde. ${tarifaSinRacha}${sufijoQc}`;
}
