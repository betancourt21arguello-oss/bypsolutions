/**
 * Motor de cruce del informe: toma las 4 fuentes y arma las filas del tablero,
 * los KPI del dia y el agregado por supervisor.
 *
 * LAS CUATRO FUENTES
 *   1. roster       (equipo_empowerlink)  -> QUIENES entran (71 elegibles).
 *   2. podioHoy     (podio_hoy)           -> QUE hicieron HOY (horas_del_dia).
 *   3. informeHoy   (informe_diario)      -> QUE proyectaron y POR QUE no.
 *   4. daily        (v_daily_podio, 30d)  -> las horas de la SEMANA para medir
 *                                             la meta de 25h.
 *
 * El cruce 2 y 3 se hace por NOMBRE, y los nombres de la vista podio_hoy no
 * siempre vienen escritos igual que en equipo_empowerlink (tildes, dobles
 * espacios). Por eso todo pasa por normalizarNombre() y NUNCA por ===.
 * Verificado el 2026-09-29: los 71 elegibles tienen fila en podio_hoy con la
 * clave normalizada (0 sin match), asi que la normalizacion alcanza.
 */

import {
  META_DIARIA_HORAS,
  META_SEMANAL_HORAS,
  diasEntre,
  normalizarNombre,
  sumarDias,
  ventanaSemana,
} from "./fechas";
import type {
  AgenteRoster,
  FilaAgente,
  FilaSupervisor,
  InformeDiaRow,
  Kpis,
  PodioDiaRow,
  PodioHoyRow,
} from "../types";

/** Las columnas numeric de Supabase pueden llegar como string ('5.69') o number. */
export function numeroSeguro(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

/** Redondeo a 2 decimales para que los KPI no muestren 16.666666666. */
function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface EntradaInforme {
  /** Fecha del informe 'YYYY-MM-DD' (hoy en Caracas). */
  fecha: string;
  roster: AgenteRoster[];
  podioHoy: PodioHoyRow[];
  informeHoy: InformeDiaRow[];
  /** v_daily_podio, ventana amplia (>= la semana en curso). */
  daily: PodioDiaRow[];
  /**
   * informe_diario de los ultimos 7 dias, para contar reincidencia de
   * ausencias (cuantos dias de la semana no mando check-in).
   */
  informe7d: InformeDiaRow[];
  /** Instante de referencia para resolver la semana en curso. */
  ahora?: Date;
}

export interface SalidaInforme {
  filas: FilaAgente[];
  kpis: Kpis;
  supervisores: FilaSupervisor[];
}

export function construirInforme(entrada: EntradaInforme): SalidaInforme {
  const { fecha, roster, podioHoy, informeHoy, daily, informe7d } = entrada;
  const ahora = entrada.ahora ?? new Date();

  // --- Indices por nombre normalizado --------------------------------------
  const idxPodio = new Map<string, PodioHoyRow>();
  for (const p of podioHoy) idxPodio.set(normalizarNombre(p.nombre), p);

  const idxInforme = new Map<string, InformeDiaRow>();
  for (const i of informeHoy) idxInforme.set(normalizarNombre(i.agente), i);

  // --- Semana de racha en curso (domingo 20:01 -> domingo 20:00) -----------
  const semana = ventanaSemana(ahora);
  const idxSemana = new Map<string, { horas: number; dias: number }>();
  const idxQcHoy = new Map<string, number>();
  for (const d of daily) {
    const k = normalizarNombre(d.nombre);
    if (d.fecha === fecha) {
      idxQcHoy.set(k, numeroSeguro(d.qc_efectivo));
    }
    // Se corta en `fecha`: el informe es de hoy y no puede sumar horas de dias
    // que todavia no pasaron.
    if (d.fecha < semana.inicio || d.fecha > fecha) continue;
    const acc = idxSemana.get(k) ?? { horas: 0, dias: 0 };
    const h = numeroSeguro(d.horas_del_dia);
    acc.horas += h;
    if (h > 0) acc.dias += 1;
    idxSemana.set(k, acc);
  }

  // --- Check-ins de los ultimos 7 dias (sin contar hoy): reincidencia -------
  const desde7 = sumarDias(fecha, -7);
  const diasConCheckin7 = new Map<string, Set<string>>();
  for (const i of informe7d) {
    if (i.fecha < desde7 || i.fecha >= fecha) continue;
    if (!i.checkin_at) continue;
    const k = normalizarNombre(i.agente);
    const set = diasConCheckin7.get(k) ?? new Set<string>();
    set.add(i.fecha);
    diasConCheckin7.set(k, set);
  }

  // --- Las filas del tablero -----------------------------------------------
  const filas: FilaAgente[] = [];

  for (const a of roster) {
    if (!a.elegible) continue;
    const k = normalizarNombre(a.nombre);
    const p = idxPodio.get(k);
    const inf = idxInforme.get(k);

    const horasHoy = p ? numeroSeguro(p.horas_del_dia) : 0;
    const tieneCheckin = Boolean(inf?.checkin_at);
    const tieneHoras = horasHoy > 0;
    const s = idxSemana.get(k) ?? { horas: 0, dias: 0 };

    filas.push({
      nombre: a.nombre,
      supervisor: a.supervisor?.trim() || "Sin supervisor",
      estado: a.estado?.trim() || "activo",
      // Verde = hizo login hoy. Las DOS senales cuentan: el check-in (aviso
      // explicito en el grupo) y las horas del portal (produccion real). Un
      // agente que produjo pero no aviso SI entro a trabajar; pintarlo de rojo
      // generaria una incidencia falsa.
      semaforo: tieneCheckin || tieneHoras ? "verde" : "rojo",
      tieneCheckin,
      tieneHoras,
      horasHoy,
      horasProyectadas:
        inf && inf.horas_proyectadas !== null
          ? numeroSeguro(inf.horas_proyectadas)
          : null,
      tareasProyectadas: inf?.tareas_proyectadas ?? null,
      horaInicio: inf?.hora_inicio ?? null,
      checkinAt: inf?.checkin_at ?? null,
      recolectorRaw: inf?.recolector_raw ?? null,
      justificacion: inf?.justificacion ?? null,
      justificacionAt: inf?.justificacion_at ?? null,
      horasSemana: r2(s.horas),
      diasSemana: s.dias,
      diasSinCheckin7: 7 - (diasConCheckin7.get(k)?.size ?? 0),
      rankHoy: p?.rank_dia ?? null,
      qcHoy: idxQcHoy.get(k) ?? null,
      provisional: p?.es_provisional ?? false,
      whatsapp: a.whatsapp?.trim() || null,
    });
  }

  // Orden por defecto: primero los ROJOS (son la accion del dia) y dentro de
  // cada grupo, los que menos horas llevan. Un informe que hay que leer no
  // puede empezar por los que ya cumplieron.
  filas.sort((a, b) => {
    if (a.semaforo !== b.semaforo) return a.semaforo === "rojo" ? -1 : 1;
    if (a.horasHoy !== b.horasHoy) return a.horasHoy - b.horasHoy;
    return a.nombre.localeCompare(b.nombre, "es");
  });


  // --- KPI ----------------------------------------------------------------
  const verdes = filas.filter((f) => f.semaforo === "verde");
  const rojos = filas.filter((f) => f.semaforo === "rojo");
  const conCheckin = filas.filter((f) => f.tieneCheckin);

  const horasHechas = r2(filas.reduce((s, f) => s + f.horasHoy, 0));
  const horasProyectadas = r2(filas.reduce((s, f) => s + (f.horasProyectadas ?? 0), 0));
  const tareasProyectadas = filas.reduce((s, f) => s + (f.tareasProyectadas ?? 0), 0);

  // Solo las horas de quienes reportaron: son el numerador honesto del
  // "proyectado vs hecho".
  const horasHechasDeReportaron = r2(conCheckin.reduce((s, f) => s + f.horasHoy, 0));

  // Dias que le quedan a la semana de racha, contando HOY. Si hoy es lunes y la
  // semana cierra el domingo, quedan 7 (lun..dom).
  const diasRestantes = Math.max(1, diasEntre(fecha, semana.fin) + 1);

  const kpis: Kpis = {
    fecha,
    total: filas.length,
    verdes: verdes.length,
    rojos: rojos.length,
    rojosJustificados: rojos.filter((f) => (f.justificacion ?? "").trim()).length,
    rojosSinJustificar: rojos.filter((f) => !(f.justificacion ?? "").trim()).length,
    horasHechas,
    horasHechasReportaron: horasHechasDeReportaron,
    horasProyectadas,
    tareasProyectadas,
    conCheckin: conCheckin.length,
    cumplenMetaDiaria: filas.filter((f) => f.horasHoy >= META_DIARIA_HORAS).length,
    cumplenMetaSemanal: filas.filter((f) => f.horasSemana >= META_SEMANAL_HORAS).length,
    // En riesgo = ni trabajando 5h TODOS los dias que quedan de la semana llega
    // a las 25h. Es la alerta que el informe existe para dar.
    enRiesgoSemanal: filas.filter(
      (f) => f.horasSemana + META_DIARIA_HORAS * diasRestantes < META_SEMANAL_HORAS
    ).length,
    deficitSemanal: r2(
      filas.reduce(
        (s, f) => s + Math.max(0, META_SEMANAL_HORAS - f.horasSemana),
        0
      )
    ),
    brechaDiaria: r2(
      filas.reduce((s, f) => s + Math.max(0, META_DIARIA_HORAS - f.horasHoy), 0)
    ),
    metaDiariaTotal: filas.length * META_DIARIA_HORAS,
    // Denominador = lo que DIJERON que harian, solo de quienes reportaron. Con
    // el total de horas hechas, los que no avisaron inflarian el porcentaje y
    // taparian justamente a quien hay que mirar.
    pctCumplimiento:
      horasProyectadas > 0
        ? Math.round((horasHechasDeReportaron / horasProyectadas) * 100)
        : 0,
    excluidosInactivo: roster.filter(
      (a) => !a.elegible && (a.motivo_exclusion ?? "").includes("inactivo")
    ).length,
    excluidosDebeEntregar: roster.filter(
      (a) =>
        !a.elegible && (a.motivo_exclusion ?? "").includes("debe entregar headmount")
    ).length,
    excluidosSinHeadmount: roster.filter(
      (a) => !a.elegible && (a.motivo_exclusion ?? "").startsWith("headmount")
    ).length,
    rosterTotal: roster.length,
  };

  // --- Agregado por supervisor --------------------------------------------
  const porSup = new Map<string, FilaAgente[]>();
  for (const f of filas) {
    const lista = porSup.get(f.supervisor) ?? [];
    lista.push(f);
    porSup.set(f.supervisor, lista);
  }

  const supervisores: FilaSupervisor[] = [...porSup.entries()]
    .map(([supervisor, lista]) => {
      const v = lista.filter((f) => f.semaforo === "verde").length;
      return {
        supervisor,
        total: lista.length,
        verdes: v,
        rojos: lista.length - v,
        horasHechas: r2(lista.reduce((s, f) => s + f.horasHoy, 0)),
        horasProyectadas: r2(lista.reduce((s, f) => s + (f.horasProyectadas ?? 0), 0)),
        pctCheckin: lista.length ? Math.round((v / lista.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.total - a.total || a.supervisor.localeCompare(b.supervisor, "es"));

  return { filas, kpis, supervisores };
}

/**
 * ============================================================================
 * PLACEHOLDERS "Asesor Comercial 001..015"
 *   En equipo_empowerlink hay 15 filas cuyo nombre es un marcador de posicion
 *   ("Asesor Comercial 001", "Asesor Comercial 13", ...) y mas con el rol pegado
 *   al nombre real ("Alejandro Davila Comercial"). NUNCA son agentes: son
 *   filas que se crean para contar vacantes de asesor comercial.
 *
 *   Mismo criterio que usa el podio (isAsesorComercial en aitrainer/podio, que
 *   detecta la palabra como token independiente para no atrapar
 *   "Comercializacion").
 *
 *   NO se filtran solos: la regla del informe es la que pidio el negocio
 *   (head_mount 'entregado' y estado no inactivo / no "debe entregar"), y
 *   cambiarla por cuenta propia seria inventar datos. Se ofrecen como un
 *   interruptor apagado por defecto, para que se vea el dato completo pero se
 *   pueda limpiar el ruido en un clic.
 * ============================================================================
 */
export function esPlaceholder(nombre: string | null | undefined): boolean {
  if (!nombre) return false;
  return /\b(comercial|asesor\s+comercial)\b/i.test(nombre.trim());
}

/** Forma minima que espera upsert_informe_checkins en p_items. */
export interface CheckinParaGuardar {
  agente: string;
  recolector_raw: string | null;
  hora_inicio: string | null;
  horas_proyectadas: number | null;
  tareas_proyectadas: number | null;
  fuente: string;
}

