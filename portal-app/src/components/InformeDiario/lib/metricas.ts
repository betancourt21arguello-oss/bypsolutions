/**
 * Motor de cruce del informe: toma las 4 fuentes y arma las filas del tablero,
 * los KPI del dia y el agregado por supervisor.
 *
 * Esta copia se trae de aitrainer/informediario para que el bundle del portal
 * quede autocontenido.
 */

import {
  META_DIARIA_HORAS,
  META_SEMANAL_HORAS,
  claveCaracas,
  diasEntre,
  normalizarNombre,
  sumarDias,
  ventanaSemana,
} from "./fechas";
import { mapPorPosicion, posicionDeNombre } from "./minute";
import { esMismoAgenteMinute } from "../../../lib/actividad";
import type {
  AgenteRoster,
  CapturaHoy,
  FilaAgente,
  FilaSupervisor,
  InformeDiaRow,
  Kpis,
  MinuteDiaRow,
  MinuteLoginRow,
  PodioDiaRow,
  PodioHoyRow,
} from "../types";

export function numeroSeguro(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface EntradaInforme {
  fecha: string;
  fechaCalendario: string;
  roster: AgenteRoster[];
  podioHoy: PodioHoyRow[];
  informeHoy: InformeDiaRow[];
  daily: PodioDiaRow[];
  minute?: MinuteDiaRow[];
  minuteOk?: boolean;
  /**
   * Segunda fuente de login: chequeo automático contra la API de Minute.
   * Solo las filas `confiable` aportan evidencia.
   */
  minuteLogin?: MinuteLoginRow[];
  minuteLoginOk?: boolean;
  informe7d: InformeDiaRow[];
  ahora?: Date;
}

export interface SalidaInforme {
  filas: FilaAgente[];
  kpis: Kpis;
  supervisores: FilaSupervisor[];
  captura: CapturaHoy;
  diasRestantes: number;
}

export function enRiesgoSemanal(f: FilaAgente, diasRestantes: number): boolean {
  return f.horasSemana + META_DIARIA_HORAS * diasRestantes < META_SEMANAL_HORAS;
}

export function construirInforme(entrada: EntradaInforme): SalidaInforme {
  const { fecha, fechaCalendario, roster, podioHoy, informeHoy, daily, informe7d } = entrada;
  const ahora = entrada.ahora ?? new Date();

  const idxPodio = new Map<string, PodioHoyRow>();
  for (const p of podioHoy) {
    if (p.fecha !== fechaCalendario) continue;
    idxPodio.set(normalizarNombre(p.nombre), p);
  }

  const fechasDisponibles = [...new Set(podioHoy.map((p) => p.fecha))].sort();
  const ultimaDisponible = fechasDisponibles.length
    ? fechasDisponibles[fechasDisponibles.length - 1]
    : null;

  const capturaHoy: CapturaHoy = {
    hay: idxPodio.size > 0,
    fecha,
    ultimaDisponible,
    provisional: [...idxPodio.values()].some((p) => p.es_provisional),
  };

  const idxInforme = new Map<string, InformeDiaRow>();
  for (const i of informeHoy) idxInforme.set(normalizarNombre(i.agente), i);

  // Login automático de Minute: solo las filas confiables. Una fila con
  // confiable=false es un fallo de la API, no un "no entró". Se guarda tanto
  // el índice exacto como la lista cruda: si el nombre del credencial no
  // coincide textual con el del roster (nombre completo vs. corto), se cruza
  // después por tokens (esMismoAgenteMinute).
  const idxLoginAuto = new Map<string, MinuteLoginRow>();
  const filasLoginAuto: MinuteLoginRow[] = [];
  for (const l of entrada.minuteLogin ?? []) {
    if (l.confiable === false) continue;
    if (l.logged_in !== true) continue;
    filasLoginAuto.push(l);
    const k = normalizarNombre(l.agente_nombre ?? "");
    if (!k) continue;
    idxLoginAuto.set(k, l);
  }

  const semana = ventanaSemana(ahora);
  const hoyCalendario = claveCaracas(ahora);
  const topeHoras = hoyCalendario > fecha ? hoyCalendario : fecha;

  const idxSemana = new Map<string, { horas: number; dias: number }>();
  const idxQcHoy = new Map<string, number>();
  for (const d of daily) {
    const k = normalizarNombre(d.nombre);
    if (d.fecha === hoyCalendario) {
      idxQcHoy.set(k, numeroSeguro(d.qc_efectivo));
    }
    if (d.fecha < semana.inicio || d.fecha > topeHoras) continue;
    const acc = idxSemana.get(k) ?? { horas: 0, dias: 0 };
    const h = numeroSeguro(d.horas_del_dia);
    acc.horas += h;
    if (h > 0) acc.dias += 1;
    idxSemana.set(k, acc);
  }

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

  const minuteIdx = mapPorPosicion(entrada.minute ?? []);

  const filas: FilaAgente[] = [];
  // Agentes que el roster marcó como "inactivo" pero entraron al informe por
  // tener actividad hoy (no cuentan como excluidos en los KPI).
  const reinclusosInactivos = new Set<string>();

  for (const a of roster) {
    const k = normalizarNombre(a.nombre);
    const p = idxPodio.get(k);
    const inf = idxInforme.get(k);

    const horasHoy = p ? numeroSeguro(p.horas_del_dia) : 0;
    const tieneCheckin = Boolean(inf?.checkin_at) && !esFilaSalida(inf);
    const tieneHoras = horasHoy > 0;
    // Login de Minute: igualdad primero y, si no, cruce por tokens (el
    // credencial guarda el nombre completo y el roster el corto).
    const loginAuto =
      idxLoginAuto.get(k) ??
      filasLoginAuto.find((l) => esMismoAgenteMinute(a.nombre, l.agente_nombre ?? ""));
    const tieneLoginMinute = Boolean(loginAuto?.logged_in);
    const activoHoy = tieneCheckin || tieneHoras || tieneLoginMinute;

    // Exclusiones del roster (RPC get_informe_roster): un agente excluido por
    // "inactivo" vuelve al informe SOLO si hay actividad hoy — la evidencia
    // manda sobre el estado guardado. El resto de las exclusiones (sin
    // headmount, debe entregar, sin supervisor) se mantienen.
    if (!a.elegible) {
      const motivo = (a.motivo_exclusion ?? "").toLowerCase();
      if (!motivo.includes("inactivo") || !activoHoy) continue;
      reinclusosInactivos.add(k);
    }
    if (!a.supervisor || a.supervisor.trim() === "" || a.supervisor.trim().toLowerCase() === "sin supervisor") continue;
    if (a.estado?.toLowerCase() === "inactivo" && !activoHoy) continue;

    const s = idxSemana.get(k) ?? { horas: 0, dias: 0 };
    const pos = posicionDeNombre(a.nombre);
    const mt = pos != null ? minuteIdx.get(pos) : undefined;

    filas.push({
      nombre: a.nombre,
      supervisor: a.supervisor?.trim() || "Sin supervisor",
      estado: a.estado?.trim() || "activo",
      semaforo:
        tieneCheckin || tieneHoras || tieneLoginMinute ? "verde" : "rojo",
      tieneCheckin,
      tieneHoras,
      tieneLoginMinute,
      minuteLoginAt: loginAuto?.checked_at ?? null,
      horasHoy,
      horasProyectadas:
        inf && inf.horas_proyectadas !== null
          ? numeroSeguro(inf.horas_proyectadas)
          : null,
      tareasProyectadas:
        inf && inf.tareas_proyectadas !== null
          ? numeroSeguro(inf.tareas_proyectadas)
          : null,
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
      sinConfirmar:
        !tieneHoras && !tieneCheckin && !tieneLoginMinute && !capturaHoy.hay,
      whatsapp: a.whatsapp?.trim() || null,
      minuteMinutos: mt ? mt.minutos : null,
      minuteVideos: mt ? mt.videos : null,
      minuteFlagged: mt ? mt.flagged : null,
      minuteAprobados: mt ? mt.aprobados : null,
      minuteLabel: mt?.user_label ?? null,
    });
  }

  filas.sort((a, b) => {
    if (a.semaforo !== b.semaforo) return a.semaforo === "rojo" ? -1 : 1;
    if (a.horasHoy !== b.horasHoy) return a.horasHoy - b.horasHoy;
    return a.nombre.localeCompare(b.nombre, "es");
  });

  const verdes = filas.filter((f) => f.semaforo === "verde");
  const rojos = filas.filter((f) => f.semaforo === "rojo");
  const conCheckin = filas.filter((f) => f.tieneCheckin);

  const horasHechas = r2(filas.reduce((s, f) => s + f.horasHoy, 0));
  const horasProyectadas = r2(filas.reduce((s, f) => s + (f.horasProyectadas ?? 0), 0));
  const tareasProyectadas = filas.reduce((s, f) => s + (f.tareasProyectadas ?? 0), 0);
  const horasHechasDeReportaron = r2(conCheckin.reduce((s, f) => s + f.horasHoy, 0));

  const minuteConActividad = [...minuteIdx.values()].filter(
    (m) => m.videos > 0 || m.minutos > 0
  ).length;
  const minuteMinutosTotales = [...minuteIdx.values()].reduce(
    (s, m) => s + (m.videos > 0 || m.minutos > 0 ? m.minutos : 0),
    0
  );
  const minuteFlaggedTotales = [...minuteIdx.values()].reduce((s, m) => s + m.flagged, 0);

  // "Entró solo por Minute": el respaldo evitó una incidencia falsa.
  const conLoginAuto = filas.filter(
    (f) => f.tieneLoginMinute && !f.tieneCheckin && !f.tieneHoras
  ).length;
  const minuteLoginConActividad = idxLoginAuto.size;

  const diasRestantes = Math.max(1, diasEntre(fecha, semana.fin) + 1);

  const kpis: Kpis = {
    fecha,
    total: filas.length,
    verdes: verdes.length,
    rojos: rojos.length,
    rojosJustificados: rojos.filter((f) => (f.justificacion ?? "").trim()).length,
    rojosSinJustificar: rojos.filter((f) => !(f.justificacion ?? "").trim()).length,
    rojosSinConfirmar: rojos.filter((f) => f.sinConfirmar).length,
    horasHechas,
    horasHechasReportaron: horasHechasDeReportaron,
    horasProyectadas,
    tareasProyectadas,
    conCheckin: conCheckin.length,
    cumplenMetaDiaria: filas.filter((f) => f.horasHoy >= META_DIARIA_HORAS).length,
    cumplenMetaSemanal: filas.filter((f) => f.horasSemana >= META_SEMANAL_HORAS).length,
    enRiesgoSemanal: filas.filter((f) => enRiesgoSemanal(f, diasRestantes)).length,
    deficitSemanal: r2(
      filas.reduce((s, f) => s + Math.max(0, META_SEMANAL_HORAS - f.horasSemana), 0)
    ),
    brechaDiaria: r2(
      filas.reduce((s, f) => s + Math.max(0, META_DIARIA_HORAS - f.horasHoy), 0)
    ),
    metaDiariaTotal: filas.length * META_DIARIA_HORAS,
    pctCumplimiento:
      horasProyectadas > 0
        ? Math.round((horasHechasDeReportaron / horasProyectadas) * 100)
        : 0,
    excluidosInactivo: roster.filter(
      (a) =>
        !a.elegible &&
        (a.motivo_exclusion ?? "").includes("inactivo") &&
        !reinclusosInactivos.has(normalizarNombre(a.nombre))
    ).length,
    excluidosDebeEntregar: roster.filter(
      (a) =>
        !a.elegible && (a.motivo_exclusion ?? "").includes("debe entregar headmount")
    ).length,
    excluidosSinHeadmount: roster.filter(
      (a) => !a.elegible && (a.motivo_exclusion ?? "").startsWith("headmount")
    ).length,
    rosterTotal: roster.length,
    minuteOk: Boolean(entrada.minuteOk),
    minuteCuentas: entrada.minute?.length ?? 0,
    minuteConActividad: minuteConActividad,
    minuteMinutos: r2(minuteMinutosTotales),
    minuteFlagged: minuteFlaggedTotales,
    minuteLoginOk: Boolean(entrada.minuteLoginOk),
    conLoginAuto,
    minuteLoginConActividad,
  };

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

  return { filas, kpis, supervisores, diasRestantes, captura: capturaHoy };
}

export type ClaveCorte =
  | "todos"
  | "conLogin"
  | "sinLogin"
  | "sinJustificar"
  | "conCheckin"
  | "sinCheckin"
  | "metaDiaria"
  | "faltanMetaHoy"
  | "metaSemanal"
  | "riesgo"
  | "conMinute"
  | "sinMinute";

export type OrdenCorte =
  | "horasHoyDesc"
  | "horasHoyAsc"
  | "horasSemanaDesc"
  | "horasSemanaAsc"
  | "minuteDesc"
  | "minuteAsc";

export interface DescripcionCorte {
  clave: ClaveCorte;
  titulo: string;
  regla: string;
  orden: OrdenCorte;
  coincide: (f: FilaAgente) => boolean;
  contraparte?: { clave: ClaveCorte; etiqueta: string };
}

export interface ContextoCorte {
  diasRestantes: number;
}

export function describirCorte(clave: ClaveCorte, ctx: ContextoCorte): DescripcionCorte {
  const { diasRestantes } = ctx;
  switch (clave) {
    case "todos":
      return {
        clave,
        titulo: "En el informe",
        regla:
          "Todos los agentes elegibles (headmount entregado y no inactivo). Los que " +
          "quedan fuera no se evalúan hoy.",
        orden: "horasHoyDesc",
        coincide: () => true,
      };
    case "conLogin":
      return {
        clave,
        titulo: "Con login",
        regla:
          "Mandaron check-in en el grupo, el portal les registró horas > 0 o el " +
          "chequeo automático de Minute confirmó actividad hoy. Las tres señales " +
          "cuentan: quien produjo pero no avisó sí entró a trabajar.",
        orden: "horasHoyDesc",
        coincide: (f) => f.semaforo === "verde",
        contraparte: { clave: "sinLogin", etiqueta: "Ver los que no registraron" },
      };
    case "sinLogin":
      return {
        clave,
        titulo: "Sin login",
        regla:
          "No hay check-in, no hay horas en el podio y el chequeo de Minute " +
          "tampoco encontró actividad. Son las incidencias del día.",
        orden: "horasHoyAsc",
        coincide: (f) => f.semaforo === "rojo",
        contraparte: { clave: "sinJustificar", etiqueta: "Ver los que faltan por justificar" },
      };
    case "sinJustificar":
      return {
        clave,
        titulo: "Sin login y sin justificar",
        regla: "No registraron entrada y todavía no tienen motivo escrito.",
        orden: "horasHoyAsc",
        coincide: (f) => f.semaforo === "rojo" && !(f.justificacion ?? "").trim(),
      };
    case "conCheckin":
      return {
        clave,
        titulo: "Con check-in",
        regla:
          "Declararon en el grupo cuántas horas iban a hacer. Es el grupo que sostiene " +
          "el % de cumplimiento: proyectado vs hecho se mide solo entre ellos.",
        orden: "horasHoyDesc",
        coincide: (f) => f.tieneCheckin,
        contraparte: { clave: "sinCheckin", etiqueta: "Ver los que no reportaron" },
      };
    case "sinCheckin":
      return {
        clave,
        titulo: "Sin check-in",
        regla:
          "No declararon horas proyectadas. Pueden haber trabajado igual, por eso se " +
          "pregunta por la producción, no por el aviso.",
        orden: "horasHoyDesc",
        coincide: (f) => !f.tieneCheckin,
        contraparte: { clave: "conCheckin", etiqueta: "Ver los que reportaron" },
      };
    case "metaDiaria":
      return {
        clave,
        titulo: `Llegaron a ${META_DIARIA_HORAS} h hoy`,
        regla: `El portal les registró ${META_DIARIA_HORAS} h o más en podio_hoy hoy.`,
        orden: "horasHoyDesc",
        coincide: (f) => f.horasHoy >= META_DIARIA_HORAS,
        contraparte: {
          clave: "faltanMetaHoy",
          etiqueta: `Ver los que no llegan a ${META_DIARIA_HORAS} h`,
        },
      };
    case "faltanMetaHoy":
      return {
        clave,
        titulo: `No llegan a ${META_DIARIA_HORAS} h hoy`,
        regla:
          "Llevan menos de la meta diaria. Aquí van las horas que todavía se pueden " +
          "recuperar antes del cierre.",
        orden: "horasHoyDesc",
        coincide: (f) => f.horasHoy < META_DIARIA_HORAS,
        contraparte: {
          clave: "metaDiaria",
          etiqueta: `Ver los que sí llegaron a ${META_DIARIA_HORAS} h`,
        },
      };
    case "metaSemanal":
      return {
        clave,
        titulo: `Ya cerraron ${META_SEMANAL_HORAS} h`,
        regla: `Acumulan ${META_SEMANAL_HORAS} h o más en la semana de racha en curso.`,
        orden: "horasSemanaDesc",
        coincide: (f) => f.horasSemana >= META_SEMANAL_HORAS,
        contraparte: { clave: "riesgo", etiqueta: "Ver los que están en riesgo" },
      };
    case "riesgo":
      return {
        clave,
        titulo: `En riesgo de los ${META_SEMANAL_HORAS} h`,
        regla:
          `No llegarían a ${META_SEMANAL_HORAS} h ni trabajando ${META_DIARIA_HORAS} h ` +
          `todos los días que quedan (${diasRestantes}).`,
        orden: "horasSemanaAsc",
        coincide: (f) => enRiesgoSemanal(f, diasRestantes),
        contraparte: {
          clave: "metaSemanal",
          etiqueta: `Ver los que ya cerraron ${META_SEMANAL_HORAS} h`,
        },
      };
    case "conMinute":
      return {
        clave,
        titulo: "Produjeron en Minute",
        regla:
          "Los marcadores 'Asesor Comercial NNN' que tienen cuenta en Minute y " +
          "subieron al menos un video hoy. Los minutos son de video producido " +
          "entre 06:00 y 21:00, no horas de trabajo.",
        orden: "minuteDesc",
        coincide: (f) => f.minuteVideos !== null && f.minuteVideos > 0,
        contraparte: { clave: "sinMinute", etiqueta: "Ver los que no produjeron" },
      };
    case "sinMinute":
      return {
        clave,
        titulo: "Sin producción en Minute",
        regla:
          "Cuentas de Minute sin ningún video hoy, más los marcadores que no " +
          "tienen cuenta. Un 0 aquí solo se afirma si HAY lectura: fuera de la " +
          "franja 06:00-21:00 no se sabe nada.",
        orden: "minuteAsc",
        coincide: (f) => f.minuteMinutos !== null && f.minuteVideos === 0,
        contraparte: { clave: "conMinute", etiqueta: "Ver los que produjeron" },
      };
  }
}

export function aplicarCorte(
  filas: FilaAgente[],
  clave: ClaveCorte,
  ctx: ContextoCorte
): FilaAgente[] {
  const d = describirCorte(clave, ctx);
  return filas.filter(d.coincide).sort((a, b) => {
    switch (d.orden) {
      case "horasHoyDesc":
        return b.horasHoy - a.horasHoy || b.horasSemana - a.horasSemana;
      case "horasHoyAsc":
        return a.horasHoy - b.horasHoy || a.horasSemana - b.horasSemana;
      case "horasSemanaDesc":
        return b.horasSemana - a.horasSemana || b.horasHoy - a.horasHoy;
      case "horasSemanaAsc":
        return a.horasSemana - b.horasSemana || a.horasHoy - b.horasHoy;
      case "minuteDesc":
        return (b.minuteMinutos ?? -1) - (a.minuteMinutos ?? -1) || a.nombre.localeCompare(b.nombre, "es");
      case "minuteAsc":
        return (a.minuteMinutos ?? -1) - (b.minuteMinutos ?? -1) || a.nombre.localeCompare(b.nombre, "es");
    }
  });
}

export function esPlaceholder(nombre: string | null | undefined): boolean {
  if (!nombre) return false;
  return /\b(comercial|asesor\s+comercial)\b/i.test(nombre.trim());
}

export interface CheckinParaGuardar {
  agente: string;
  recolector_raw: string | null;
  hora_inicio: string | null;
  horas_proyectadas: number | null;
  tareas_proyectadas: number | null;
  fuente: string;
}

export const FUENTE_SALIDA = "whatsapp_salida";

export function esFilaSalida(inf: InformeDiaRow | undefined | null): boolean {
  return Boolean(inf?.checkin_at) && inf?.fuente === FUENTE_SALIDA;
}
