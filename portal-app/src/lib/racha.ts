/**
 * ============================================================================
 * SISTEMA DE RACHAS (portado de aitrainer/podio → portal-app)
 * ============================================================================
 * Fuente de datos: public.equipo_snapshot vía la RPC SECURITY DEFINER
 * get_podio_snapshots(p_dias), concedida a anon/authenticated
 * (migración 20240101000043_podio_snapshots_racha.sql).
 *
 * Regla de negocio (podio):
 *   - La semana de racha abre el DOMINGO a las 8:01 pm (hora Venezuela) y cierra
 *     el DOMINGO siguiente a las 8:00 pm.
 *   - Cada semana cerrada debe tener >= 25h aprobadas para contar como racha.
 *
 * Cómo se miden las horas (equipo_snapshot):
 *   `horas_aprobadas` del snapshot es el ACUMULADO DEL MES al momento del
 *   export (~01:13 hora Caracas), NO el dato del día. Por eso cada semana se
 *   mide por DIFERENCIA entre los bordes de la semana:
 *
 *     horas(semana) = acc(lunes siguiente al cierre) - acc(lunes posterior a la apertura)
 *
 * Regla del portal para el KPI (tieneRacha):
 *   En racha si cumplió la SEMANA ANTERIOR con 25h (cadena del podio),
 *   O si ya lleva 25h en la SEMANA ACTUAL,
 *   O si su PROMEDIO de la semana actual es >= 5 h/día.
 * ============================================================================
 */

/** Venezuela no tiene horario de verano: UTC-4 todo el año. */
export const OFFSET_CARACAS_MIN = -240;
export const HORA_APERTURA = 20;
export const MINUTO_APERTURA = 1;
export const HORA_CIERRE = 20;

export const META_SEMANAL_HORAS = 25;
export const META_DIARIA_HORAS = 5;
export const VERDES_META_MES = 4;

/** Días de snapshots que se piden a Supabase (y ventana que se evalúa). */
export const DIAS_HISTORIAL_RACHA = 60;
/** Semanas cerradas hacia atrás que se evalúan para la cadena de racha. */
export const SEMANAS_EVALUADAS = 6;
/**
 * Hora (Caracas) a la que se considera que el snapshot del día ya debería
 * existir (el exportador corre ~01:13; se deja margen).
 */
export const HORA_SNAPSHOT_DISPONIBLE = 3;

/** Fila cruda de public.equipo_snapshot vía RPC get_podio_snapshots(). */
export interface SnapshotRow {
  nombre: string;
  /** 'YYYY-MM-DD' (zona Caracas del exportador). */
  fecha: string;
  horas_aprobadas: string | null;
  /** Cuándo se insertó la fila en Supabase (des-duplica múltiples exports). */
  created_at?: string | null;
}

/** Campos del miembro que necesita el cálculo de racha. */
export interface RachaMember {
  nombre: string;
  horas_aprobadas: string | null;
  prev_month?: string | null;
}

/** Rango semanal en el que se evalúa la racha (domingo 20:01 → domingo 20:00). */
export interface RangoSemana {
  inicio: string;
  fin: string;
  cierraMs: number;
  abreMs: number;
}

/** Una semana ya cerrada, con las horas aprobadas computadas para la racha. */
export interface SemanaRacha {
  inicio: string;
  fin: string;
  horas: number;
  cumple: boolean;
  evaluable: boolean;
  /** El cierre se leyó del valor en vivo (aún sin snapshot del lunes). */
  preliminar: boolean;
  /** Se contabilizó por suma de deltas diarios (cambio de mes / correcciones). */
  porDeltas: boolean;
  esDelMes: boolean;
}

/** Estado diario dentro de la semana en curso. */
export interface DiaRacha {
  fecha: string;
  horas: number;
  esHoy: boolean;
  esFuturo: boolean;
}

export interface RachaInfo {
  /** ¿Cumple la cadena de semanas cerradas? (criterio del podio). */
  enRacha: boolean;
  /** Semanas cerradas consecutivas con 25h+. */
  semanasEnRacha: number;
  historialSuficiente: boolean;
  estadoSemana: 'racha' | 'sin-racha' | 'sin-datos';

  semana: RangoSemana;
  horasSemana: number;
  metaSemanal: number;
  faltanSemana: number;
  pctSemana: number;
  evaluableSemana: boolean;

  horasHoy: number;
  metaDiaria: number;
  promedioDiario: number;
  ritmoNecesario: number;
  objetivoHoy: number;
  diasTranscurridos: number;
  diasRestantes: number;
  requiereFinDeSemana: boolean;
  dias: DiaRacha[];

  verdes: number;
  verdesMeta: number;
  semanasCerradas: SemanaRacha[];
  semanasMes: SemanaRacha[];
  horasMes: number;
  metaMensualAlcanzada: boolean;
}

// --- Helpers de fecha/hora Caracas -----------------------------------------

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' en hora Venezuela para un instante dado. */
export function claveCaracas(fecha: Date): string {
  const v = new Date(fecha.getTime() + OFFSET_CARACAS_MIN * 60_000);
  return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
}

export function partesCaracas(fecha: Date) {
  const v = new Date(fecha.getTime() + OFFSET_CARACAS_MIN * 60_000);
  return {
    key: `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`,
    dow: v.getUTCDay(),
    hh: v.getUTCHours(),
    mm: v.getUTCMinutes(),
  };
}

export function sumarDias(key: string, dias: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const v = new Date(Date.UTC(y, m - 1, d + dias));
  return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
}

/** Días calendario completos entre dos claves 'YYYY-MM-DD' (hasta - desde). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000
  );
}

export function dowDe(key: string): number {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

function mesDe(key: string): string {
  return key.slice(0, 7);
}

/**
 * Semana de racha vigente para un instante: domingo 20:01 → domingo 20:00.
 * Si es domingo y aún no son las 20:01, la semana vigente es la que abrió el
 * domingo anterior (y que cierra HOY a las 8:00 pm).
 */
export function ventanaSemana(ahora: Date = new Date()): RangoSemana {
  const p = partesCaracas(ahora);
  const yaAbrioHoy =
    p.dow === 0 && (p.hh > HORA_APERTURA || (p.hh === HORA_APERTURA && p.mm >= MINUTO_APERTURA));
  const diasAtras = p.dow === 0 ? (yaAbrioHoy ? 0 : 7) : p.dow;
  const inicio = sumarDias(p.key, -diasAtras);
  const fin = sumarDias(inicio, 7);
  return {
    inicio,
    fin,
    abreMs: Date.parse(`${inicio}T20:01:00-04:00`),
    cierraMs: Date.parse(`${fin}T20:00:00-04:00`),
  };
}

/** Nombre comparable: sin acentos, sin espacios dobles, minúsculas. */
export function normalizarNombre(nombre: string): string {
  return (nombre || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

// --- Parseo de horas --------------------------------------------------------

/** Parseo de horas: las columnas de horas en Supabase son TEXT ("8,2", "8.2", "", null). */
export function parseHoras(valor: string | null | undefined): number {
  const n = parseFloat(String(valor || '0').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}

/** Horas netas del mes: horas_aprobadas − prev_month (si prev_month > 0). */
export function getNetHours(
  horas: number,
  prevMonth: string | null | undefined = null
): number {
  const prev = parseHoras(prevMonth);
  return prev > 0 ? Math.max(0, horas - prev) : horas;
}

/** Horas del mes corriente de un miembro: horas_aprobadas − prev_month. */
export function getHorasMes(
  member: Pick<RachaMember, 'horas_aprobadas' | 'prev_month'> | null | undefined
): number {
  if (!member) return 0;
  return getNetHours(parseHoras(member.horas_aprobadas), member.prev_month);
}

// --- Índice de snapshots ----------------------------------------------------

interface PuntoSnapshot {
  fecha: string;
  acc: number;
}

interface Borde {
  acc: number;
  fecha: string | null;
  /** true cuando el borde se leyó del valor en vivo (snapshot aún inexistente). */
  vivo: boolean;
}

/** Agrupa las filas de equipo_snapshot por agente normalizado, ordenadas por fecha. */
export function indexarSnapshots(
  filas: SnapshotRow[]
): Map<string, PuntoSnapshot[]> {
  const porAgente = new Map<string, Map<string, number>>();
  for (const fila of filas || []) {
    if (!fila || !fila.nombre || !fila.fecha) continue;
    const nombre = normalizarNombre(fila.nombre);
    const fecha = String(fila.fecha).slice(0, 10);
    let serie = porAgente.get(nombre);
    if (!serie) {
      serie = new Map<string, number>();
      porAgente.set(nombre, serie);
    }
    // Múltiples exports por día: se queda la última (orden de llegada).
    serie.set(fecha, parseHoras(fila.horas_aprobadas));
  }

  const salida = new Map<string, PuntoSnapshot[]>();
  porAgente.forEach((serie, nombre) => {
    salida.set(
      nombre,
      Array.from(serie.entries())
        .map(([fecha, acc]) => ({ fecha, acc }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
    );
  });
  return salida;
}

/**
 * Suma de deltas diarios positivos entre dos bordes. Respaldo cuando la
 * diferencia de acumulados sale negativa (cambio de mes o correcciones).
 * Devuelve null si no hay muestras suficientes.
 */
function horasPorDeltas(
  puntos: PuntoSnapshot[],
  desde: string,
  hasta: string
): number | null {
  let anterior: PuntoSnapshot | null = null;
  let ultimoIndice = -1;
  for (let i = 0; i < puntos.length; i++) {
    if (puntos[i].fecha <= desde) {
      anterior = puntos[i];
      ultimoIndice = i;
    } else break;
  }
  if (!anterior) return null;

  let total = 0;
  let deltas = 0;
  for (let i = ultimoIndice + 1; i < puntos.length && puntos[i].fecha <= hasta; i++) {
    const delta = puntos[i].acc - anterior.acc;
    if (delta > 0) total += delta;
    anterior = puntos[i];
    deltas++;
  }
  return deltas > 0 ? total : null;
}

interface MedidaSemana {
  horas: number;
  evaluable: boolean;
  preliminar: boolean;
  porDeltas: boolean;
}

/**
 * Calcula la racha de UN agente.
 * @param member fila viva del equipo (horas_aprobadas + prev_month)
 * @param serie  snapshots del agente (acumulados por fecha)
 */
export function computeRacha(
  member: Pick<RachaMember, 'horas_aprobadas' | 'prev_month'> | null | undefined,
  serie: PuntoSnapshot[] | undefined,
  ahora: Date = new Date()
): RachaInfo {
  const semana = ventanaSemana(ahora);
  const hoy = claveCaracas(ahora);
  const horaLocal = partesCaracas(ahora).hh;
  const puntos = (serie || []).slice().sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultima = puntos.length ? puntos[puntos.length - 1] : null;
  // Acumulado más fresco conocido: la fila viva del equipo.
  const accVivo = Math.max(parseHoras(member?.horas_aprobadas), ultima ? ultima.acc : 0);
  const horasMes = getHorasMes(member);

  /**
   * ¿Se puede usar el valor en vivo como borde de ese día?
   *  - El borde es futuro: sí, el vivo es la mejor aproximación.
   *  - El borde es HOY y el exportador aún no corrió: sí.
   *  - El borde es HOY pero el snapshot ya debería existir y no está: NO, porque
   *    el vivo ya incluye producción del día siguiente y contaminaría la semana.
   */
  const puedeUsarVivo = (diaRef: string) =>
    diaRef > hoy || (diaRef === hoy && horaLocal < HORA_SNAPSHOT_DISPONIBLE);

  /** Valor acumulado en un borde semanal (el lunes posterior a cada domingo). */
  const borde = (diaRef: string): Borde | null => {
    let muestra: PuntoSnapshot | null = null;
    for (const p of puntos) {
      if (p.fecha <= diaRef) muestra = p;
      else break;
    }
    if (muestra && muestra.fecha === diaRef) {
      return { acc: muestra.acc, fecha: muestra.fecha, vivo: false };
    }
    if (puedeUsarVivo(diaRef)) return { acc: accVivo, fecha: null, vivo: true };
    // Borde pasado sin snapshot exacto: se tolera un día de desfase (exportador
    // caído un día). Más atrás se considera historial insuficiente.
    if (muestra && diasEntre(muestra.fecha, diaRef) <= 1) {
      return { acc: muestra.acc, fecha: muestra.fecha, vivo: false };
    }
    return null;
  };

  const medir = (inicio: string, fin: string): MedidaSemana => {
    const abre = borde(sumarDias(inicio, 1));
    const cierra = borde(sumarDias(fin, 1));
    if (!abre || !cierra) {
      return { horas: 0, evaluable: false, preliminar: false, porDeltas: false };
    }
    const preliminar = cierra.vivo || abre.vivo;
    const diferencia = cierra.acc - abre.acc;
    if (diferencia >= 0) {
      return { horas: diferencia, evaluable: true, preliminar, porDeltas: false };
    }
    // Cambio de mes / correcciones: se recalcula sumando deltas diarios.
    const alt = horasPorDeltas(puntos, sumarDias(inicio, 1), sumarDias(fin, 1));
    if (alt === null) {
      return { horas: 0, evaluable: false, preliminar, porDeltas: false };
    }
    return { horas: alt, evaluable: true, preliminar, porDeltas: true };
  };

  // --- Semana en curso -----------------------------------------------------
  const actual = medir(semana.inicio, semana.fin);
  const horasSemana = actual.horas;

  // --- Semanas cerradas (cadena de racha) ----------------------------------
  const semanasCerradas: SemanaRacha[] = [];
  for (let i = 1; i <= SEMANAS_EVALUADAS; i++) {
    const inicio = sumarDias(semana.inicio, -7 * i);
    const fin = sumarDias(inicio, 7);
    const m = medir(inicio, fin);
    semanasCerradas.push({
      inicio,
      fin,
      horas: m.horas,
      evaluable: m.evaluable,
      cumple: m.evaluable && m.horas >= META_SEMANAL_HORAS,
      preliminar: m.preliminar,
      porDeltas: m.porDeltas,
      esDelMes: mesDe(fin) === mesDe(hoy),
    });
  }

  let semanasEnRacha = 0;
  for (const s of semanasCerradas) {
    if (!s.evaluable || !s.cumple) break;
    semanasEnRacha++;
  }
  const historialSuficiente = semanasCerradas.some((s) => s.evaluable);
  const enRacha = semanasEnRacha >= 1;

  // --- Racha diaria dentro de la semana en curso ---------------------------
  // La semana se mide por bordes lunes→lunes (semana laboral lun→dom).
  const dias: DiaRacha[] = [];
  for (let i = 1; i <= 7; i++) {
    const dia = sumarDias(semana.inicio, i);
    if (dia > hoy) {
      dias.push({ fecha: dia, horas: 0, esHoy: false, esFuturo: true });
      continue;
    }
    const desde = borde(dia);
    const hasta = borde(sumarDias(dia, 1));
    const horasDia = desde && hasta ? Math.max(0, hasta.acc - desde.acc) : 0;
    dias.push({ fecha: dia, horas: horasDia, esHoy: dia === hoy, esFuturo: false });
  }
  const horasHoy = dias.find((d) => d.esHoy)?.horas ?? 0;

  // --- Ritmo --------------------------------------------------------------
  const diasTranscurridos = Math.max(1, Math.min(8, diasEntre(semana.inicio, hoy) + 1));
  const diasRestantes = Math.max(0, diasEntre(hoy, semana.fin));
  const faltanSemana = Math.max(0, META_SEMANAL_HORAS - horasSemana);
  const quedaHoy = partesCaracas(ahora).hh < HORA_CIERRE ? 1 : 0;
  const diasUtiles = Math.max(1, diasRestantes + quedaHoy);
  const ritmoNecesario = faltanSemana > 0 ? faltanSemana / diasUtiles : 0;
  const promedioDiario = horasSemana / diasTranscurridos;
  const objetivoHoy =
    faltanSemana > 0 ? Math.min(faltanSemana, Math.max(META_DIARIA_HORAS, ritmoNecesario)) : 0;

  // --- Verdes del mes (semanas cerradas con racha dentro del mes) ----------
  const semanasMes = semanasCerradas.filter((s) => s.esDelMes && s.evaluable);
  const verdes = Math.min(VERDES_META_MES, semanasMes.filter((s) => s.cumple).length);

  const estadoSemana: RachaInfo['estadoSemana'] = enRacha
    ? 'racha'
    : historialSuficiente
    ? 'sin-racha'
    : 'sin-datos';

  return {
    enRacha,
    semanasEnRacha,
    historialSuficiente,
    estadoSemana,
    semana,
    horasSemana,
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
    verdes,
    verdesMeta: VERDES_META_MES,
    semanasCerradas,
    semanasMes,
    horasMes,
    metaMensualAlcanzada: horasMes >= 100,
  };
}

/**
 * Racha de todos los miembros, indexada por el nombre EXACTO que viene en
 * equipo_empowerlink (el nombre que usan las URLs del podio).
 */
export function construirRachaMap(
  members: Pick<RachaMember, 'nombre' | 'horas_aprobadas' | 'prev_month'>[],
  filas: SnapshotRow[],
  ahora: Date = new Date()
): Map<string, RachaInfo> {
  const indices = indexarSnapshots(filas);
  const mapa = new Map<string, RachaInfo>();
  for (const m of members || []) {
    mapa.set(m.nombre, computeRacha(m, indices.get(normalizarNombre(m.nombre)), ahora));
  }
  return mapa;
}

/**
 * CRITERIO DEL KPI DEL PORTAL (define "en racha"):
 *   1. Semana anterior cerrada con 25h+ (cadena del podio, `enRacha`), O
 *   2. ya lleva 25h en la semana actual, O
 *   3. promedio de la semana actual >= 5 h/día.
 */
export function tieneRacha(racha: RachaInfo | null | undefined): boolean {
  if (!racha) return false;
  return (
    racha.enRacha ||
    racha.horasSemana >= META_SEMANAL_HORAS ||
    racha.promedioDiario >= META_DIARIA_HORAS
  );
}