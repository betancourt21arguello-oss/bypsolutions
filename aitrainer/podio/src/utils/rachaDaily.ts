import {
  DiaRacha,
  EquipoMember,
  PodioDiaRow,
  PodioMesRow,
  QcInfo,
  RachaInfo,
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
  /**
   * Horas APROBADAS del día, cuando la fila viene verificada contra la RPC.
   * null en las filas anteriores al backfill: ahí el QC sigue saliendo del
   * snapshot y no hay desglose aprobada/producida.
   */
  aprobadas: number | null;
}

/** Serie de un agente: días con dato + índice fecha→día. */
interface SerieDaily {
  dias: DiaDaily[];
  porFecha: Map<string, DiaDaily>;
}

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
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

  for (const fila of filas || []) {
    if (!fila || !fila.nombre || !fila.fecha) continue;
    const nombre = normalizarNombre(fila.nombre);
    // Postgres devuelve 'YYYY-MM-DD' para date; algunos clientes lo pasan como
    // 'YYYY-MM-DDTHH:mm:ss'. Nos quedamos con la parte de la fecha.
    const fecha = String(fila.fecha).slice(0, 10);
    let serie = porAgente.get(nombre);
    if (!serie) {
      serie = new Map<string, DiaDaily>();
      porAgente.set(nombre, serie);
    }
    // Última gana: el exportador reescribe la fila del día si corrige datos.
    // `aprobadas` en null = fila no verificada: se trata como "no sabemos", y
    // las funciones de abajo caen a la producción para no afirmar de más.
    serie.set(fecha, {
      fecha,
      horas: num(fila.horas_del_dia),
      qc: num(fila.qc_efectivo),
      esProvisional: !!fila.es_provisional,
      aprobadas: fila.horas_aprobadas_dia == null ? null : num(fila.horas_aprobadas_dia),
    });
  }

  const salida = new Map<string, SerieDaily>();
  porAgente.forEach((serie, nombre) => {
    const dias = Array.from(serie.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
    salida.set(nombre, { dias, porFecha: new Map(dias.map((d) => [d.fecha, d])) });
  });
  return salida;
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
 * Suma de horas de una ventana de fechas INCLUSIVE.
 * Devuelve null si la ventana tiene días sin dato: antes que mostrar un total
 * incompleto como si fuera real, la semana queda `evaluable: false` y la racha
 * no se castiga. Es el mismo criterio de "no romper sin evidencia" que usaba
 * racha.ts, pero acá la ausencia de datos es real (el exportador no corrió).
 *
 * `aprobadas` es lo que mide la META de 25h: la meta es contractual y se
 * cumple con horas aprobadas, no con horas tecleadas. Por eso se suman por
 * separado de la producción, que es lo que se PAGA (ver computeRachaDaily).
 * Cuando un día no está verificado (`aprobadas === null`) se usa la producción
 * como mejor estimación disponible.
 *
 * `qc` NO se suma: en_espera_qc es el SALDO pendiente de aprobación, y el mismo
 * saldo se repite en días consecutivos (Brandy: 11.7 el 25 y el 26). Sumarlo
 * contaría esas horas dos veces. Se devuelve el último valor > 0 de la ventana,
 * que es el saldo vigente. Bug real, detectado al contrastar con producción.
 */
function sumarVentana(
  serie: SerieDaily | undefined,
  desde: string,
  hasta: string
): { horas: number; aprobadas: number; qc: number } | null {
  if (!serie) return null;
  let horas = 0;
  let aprobadas = 0;
  let qc = 0;
  const total = diasEntre(desde, hasta) + 1;
  for (let i = 0; i < total; i++) {
    const dia = serie.porFecha.get(sumarDias(desde, i));
    if (!dia) return null; // hueco en el medio: no se puede afirmar la semana
    horas += dia.horas;
    aprobadas += dia.aprobadas ?? dia.horas;
    if (dia.qc > 0) qc = dia.qc; // último saldo, no suma
  }
  return { horas, aprobadas, qc };
}

/**
 * Una semana de racha (lunes→domingo) medida sobre las horas del día.
 * `evaluable` es false cuando faltan días en la serie: no se afirma nada que
 * los datos no sostengan.
 *
 * Devuelve producción y aprobadas por separado porque JUGAN DISTINTOS
 * papeles: la producción se PAGA, las aprobadas son las que cuentan para la
 * meta de 25h.
 */
function medirSemana(
  serie: SerieDaily | undefined,
  inicio: string,
  fin: string,
  hoy: string
): { horas: number; aprobadas: number; qc: number; evaluable: boolean; esDelMes: boolean } {
  const esDelMes = mesDe(fin) === mesDe(hoy);
  const completa = sumarVentana(serie, inicio, fin);
  if (completa) return { ...completa, evaluable: true, esDelMes };

  // La semana en curso tiene días futuros que todavía no existen. Se mide solo
  // hasta hoy; si tampoco hay datos de los días que YA pasaron, no es evaluable.
  if (fin > hoy) {
    const hastaHoy = sumarVentana(serie, inicio, hoy);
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
function rachaDiaria(serie: SerieDaily | undefined, hoy: string): number {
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
    if (!dia || dia.horas <= 0) break;
    cuenta++;
    cursor = sumarDias(cursor, -1);
  }
  return cuenta;
}

/**
 * Calcula la racha de UN agente sobre sus horas diarias.
 *
 * @param member  fila de equipo_empowerlink (solo nombre + valor vivo de respaldo)
 * @param serie   días de daily_podio del agente, ya indexados
 * @param mes     totales del mes de get_podio_mes (puede ser undefined)
 * @param ahora   instante de referencia (inyectable para tests)
 */
export function computeRachaDaily(
  member: Pick<EquipoMember, "nombre" | "horas_aprobadas" | "prev_month"> | null | undefined,
  serie: SerieDaily | undefined,
  mes: PodioMesRow | undefined,
  ahora: Date = new Date()
): RachaInfo {
  const semana = ventanaSemana(ahora);
  const hoy = claveCaracas(ahora);
  const horaLocal = partesCaracas(ahora).hh;

  // La semana de racha va de LUNES a DOMINGO: el domingo de apertura (20:01)
  // pertenece a la semana que acaba de cerrar, y el de cierre (20:00) cuenta
  // para la que está por cerrarse. Misma convención que racha.ts, pero como
  // ahora cada día trae su propio dato no hace falta ningún borde ni ajuste.
  const semanaInicio = sumarDias(semana.inicio, 1);
  const semanaFin = semana.fin;

  const actual = medirSemana(serie, semanaInicio, semanaFin, hoy);

  // LA META DE 25h SE MIDE SOBRE APROBADAS, no sobre producción.
  //
  // Por qué: la meta es contractual y la tarifa ($2.50 vs $2.00) depende de
  // cumplirla, así que tiene que contar lo que QC aprueba, no lo que la persona
  // tecleó. Con producción, un agente con 26h producidas y 22h aprobadas
  // figuraba en verde cuando en realidad le faltaban 3h; y al revés, cuando el
  // QC aprobaba con rezago del día anterior, la racha se rompía sola.
  //
  // `horasSemana` conserva el nombre histórico pero ahora vale lo aprobado, que
  // es lo que compara contra META_SEMANAL_HORAS en TODO el archivo. La
  // producción sigue disponible en `actual.horas` para el pago y el desglose.
  const horasSemana = actual.aprobadas;
  const horasSemanaProducidas = actual.horas;
  const qcSemana = actual.qc;

  // --- Semanas cerradas (cadena de racha) -----------------------------------
  // `cumple` compara APROBADAS contra la meta. El QC NO suma para una semana ya
  // cerrada: si al cerrar no habia aprobado, no hay racha que se conceda en
  // retrospectiva. Para la semana EN CURSO si se proyecta (ver
  // cumpleProyectado mas abajo).
  const semanasCerradas: RachaInfo["semanasCerradas"] = [];
  for (let i = 1; i <= SEMANAS_EVALUADAS; i++) {
    const inicio = sumarDias(semanaInicio, -7 * i);
    const fin = sumarDias(inicio, 6);
    const m = medirSemana(serie, inicio, fin, hoy);
    semanasCerradas.push({
      inicio,
      fin,
      horas: m.horas,
      cumple: m.evaluable && m.aprobadas >= META_SEMANAL_HORAS,
      evaluable: m.evaluable,
      preliminar: false,
      porDeltas: false,
      esDelMes: m.esDelMes,
    });
  }

  let semanasEnRacha = 0;
  for (const s of semanasCerradas) {
    if (!s.evaluable || !s.cumple) break;
    semanasEnRacha++;
  }
  const historialSuficiente = semanasCerradas.some((s) => s.evaluable);
  const enRacha = semanasEnRacha >= 1;

  // --- Rejilla de 7 días de la semana en curso ------------------------------
  const dias: DiaRacha[] = [];
  for (let i = 0; i < 7; i++) {
    const fecha = sumarDias(semanaInicio, i);
    if (fecha > hoy) {
      dias.push({ fecha, horas: 0, qc: 0, esHoy: false, esFuturo: true });
      continue;
    }
    const dia = serie?.porFecha.get(fecha);
    dias.push({
      fecha,
      // Sin fila = el exportador no corrió ese día. Se marca sinDatos para que
      // la UI no lo pinte como un 0 que parece "no produjo nada".
      horas: dia ? dia.horas : 0,
      qc: dia ? dia.qc : 0,
      esHoy: fecha === hoy,
      esFuturo: false,
      sinDatos: !dia,
    });
  }
  const horasHoy = dias.find((d) => d.esHoy)?.horas ?? 0;

  // --- Ritmo ---------------------------------------------------------------
  const diasTranscurridos = Math.max(1, Math.min(7, diasEntre(semanaInicio, hoy) + 1));
  const diasRestantes = Math.max(0, diasEntre(hoy, semanaFin));
  const faltanSemana = Math.max(0, META_SEMANAL_HORAS - horasSemana);
  const quedaHoy = horaLocal < 20 ? 1 : 0;
  const diasUtiles = Math.max(1, diasRestantes + quedaHoy);
  const ritmoNecesario = faltanSemana > 0 ? faltanSemana / diasUtiles : 0;
  const promedioDiario = horasSemana / diasTranscurridos;
  const objetivoHoy =
    faltanSemana > 0 ? Math.min(faltanSemana, Math.max(META_DIARIA_HORAS, ritmoNecesario)) : 0;

  // --- Verdes del mes ------------------------------------------------------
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
  // daily_podio manda SIEMPRE que haya fila. El ciclo de pago arranca cuando
  // arrancó el exportador (13/09): lo anterior ya se liquidó, así que el
  // acumulado de horas_aprobadas lo volvería a contar y se pagaría de más.
  // Por eso `mes_cubierto` (que dice si la tabla cubre el día 1 del mes) ya no
  // condiciona el pago: solo informa que la cobertura empezó a mitad de mes.
  //
  // El respaldo (acumulado vivo − prev_month) queda para el miembro que nunca
  // entró al exportador y por lo tanto no tiene fila en get_podio_mes.
  const horasMes = mes ? mes.horas_mes : horasNetas(member?.horas_aprobadas, member?.prev_month);

  // --- Racha de la semana EN CURSO: aprobada + QC ----------------------------
  // Pedido del 2026-09-26: la racha se concede si la semana llega a 25h sumando
  // lo que ya esta en QC, aunque QC todavia no lo haya aprobado. La diferencia
  // con la racha consolidada se marca aparte (`rachaPendienteAprobacion`) para
  // que la UI pueda avisar con una barra amarilla en vez de fingir un verde.
  //
  // Por que es razonable: el QC es un tramite que ya esta en marcha en la
  // al agente por un retraso del revisor no cambia las horas que trabajo. Lo que
  // NO se hace es dar por consolidada una racha que aun no se aprobo: por eso el
  // flag de pendiente, y por eso las semanas CERRADAS siguen exigiendo aprobadas.
  const cumpleProyectado = horasSemana + qcSemana >= META_SEMANAL_HORAS;
  // Solo hay QC que esperar si de verdad aporta: si aprobada sola ya alcanza la
  // meta, el amarillo sería ruido.
  const rachaPendienteAprobacion = cumpleProyectado && horasSemana < META_SEMANAL_HORAS && qcSemana > 0;

  const estadoSemana: RachaInfo["estadoSemana"] = enRacha || cumpleProyectado
    ? "racha"
    : historialSuficiente
    ? "sin-racha"
    : "sin-datos";

  return {
    enRacha,
    semanasEnRacha,
    historialSuficiente,
    estadoSemana,
    semana,
    horasSemana,
    horasSemanaProducidas,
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
    rachaDias: rachaDiaria(serie, hoy),
    qc: qcInfo,
    horasMesQc: mes?.horas_qc ?? 0,
    horasMesAprobadas: mes?.horas_aprobadas_mes ?? null,
    verificado: mes?.verificado === true,
    cumpleProyectado,
    rachaPendienteAprobacion,
    horasSemanaProyectado: horasSemana + qcSemana,
    verdes,
    verdesMeta: VERDES_META_MES,
    semanasCerradas,
    semanasMes,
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
 * Racha de todos los miembros, indexada por el nombre EXACTO que viene en
 * equipo_empowerlink (el que usan las URLs del podio).
 */
export function construirRachaDailyMap(
  members: Pick<EquipoMember, "nombre" | "horas_aprobadas" | "prev_month">[],
  filas: PodioDiaRow[],
  mesRows: PodioMesRow[],
  ahora: Date = new Date()
): Map<string, RachaInfo> {
  const series = indexarDaily(filas);
  const meses = indexarMes(mesRows);
  const mapa = new Map<string, RachaInfo>();
  for (const m of members || []) {
    const clave = normalizarNombre(m.nombre);
    mapa.set(m.nombre, computeRachaDaily(m, series.get(clave), meses.get(clave), ahora));
  }
  return mapa;
}

/** Frase corta y accionable, ahora con el desglose de QC. */
export function fraseRacha(racha: RachaInfo | null | undefined): string {
  if (!racha) return "Racha en evaluación: aún no hay historial suficiente.";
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
  if (racha.verificado && racha.horasMesAprobadas !== null) {
    sufijoQc =
      ` Mes verificado: ${racha.horasMes.toFixed(1)}h producidas, ` +
      `${(racha.horasMesAprobadas as number).toFixed(1)}h aprobadas y ` +
      `${racha.horasMesQc.toFixed(1)}h esperando QC.`;
  }

  // La racha de la semana en curso se concede sumando el QC pendiente. Se dice
  // explicitamente que esta pendiente de aprobacion, para que nadie confunda
  // este verde con uno ya consolidado.
  if (racha.rachaPendienteAprobacion) {
    return (
      `Racha en curso: ${racha.horasSemana.toFixed(1)}h aprobadas + ` +
      `${racha.qc.horasSemana.toFixed(1)}h en QC = ` +
      `${racha.horasSemanaProyectado.toFixed(1)}h. ` +
      `Ya alcanzas las 25h, pero ${racha.faltanSemana.toFixed(1)}h siguen en QC: ` +
      `se confirman cuando QC las apruebe.${sufijoQc}`
    );
  }
  if (racha.enRacha) {
    const semanas = `${racha.semanasEnRacha} semana${racha.semanasEnRacha === 1 ? "" : "s"}`;
    return `Racha activa (${semanas} verde${racha.semanasEnRacha === 1 ? "" : "s"}). Mantén 25h semanales y conservas $2.50/h.${sufijoQc}`;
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
  return `Sin racha: faltan ${racha.faltanSemana.toFixed(1)}h para recuperar los $2.50/h.${sufijoQc}`;
}