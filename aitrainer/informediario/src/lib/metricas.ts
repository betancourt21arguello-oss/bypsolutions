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
  claveCaracas,
  diasEntre,
  normalizarNombre,
  sumarDias,
  ventanaSemana,
} from "./fechas";
import type {
  AgenteRoster,
  CapturaHoy,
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
  /**
   * Si el dia del informe tiene horas propias. La pantalla lo necesita para no
   * presentar un tablero sin datos como si el equipo no hubiera trabajado, y
   * para poder decir que dia es el ultimo disponible.
   */
  captura: CapturaHoy;
  /**
   * Dias que le quedan a la semana de racha, contando hoy. Se expone porque el
   * drill-down de los KPI (describirCorte) necesita la MISMA ventana para
   * repetir la regla de "en riesgo"; si el modal recalculara la semana por su
   * cuenta, podria listar a alguien que el numero de la tarjeta no cuenta.
   */
  diasRestantes: number;
}

/**
 * Regla de "en riesgo", aislada para que el KPI y el listado usen exactamente
 * el mismo predicado: no llega a 25h ni trabajando 5h todos los dias que
 * quedan de la semana (domingo 20:01 -> domingo 20:00).
 */
export function enRiesgoSemanal(f: FilaAgente, diasRestantes: number): boolean {
  return f.horasSemana + META_DIARIA_HORAS * diasRestantes < META_SEMANAL_HORAS;
}

export function construirInforme(entrada: EntradaInforme): SalidaInforme {
  const { fecha, roster, podioHoy, informeHoy, daily, informe7d } = entrada;
  const ahora = entrada.ahora ?? new Date();

  // --- LAS HORAS DE HOY: solo las del dia del INFORME, nunca las de otro dia.
  //
  // `podio_hoy` esta definida como `daily_podio WHERE fecha = max(fecha)`: es la
  // ULTIMA captura que hay, NO la del dia que se esta reportando. Y `daily_podio`
  // esta etiquetado por FECHA DE CALENDARIO, mientras el dia del informe corre de
  // `D-1 20:01` a `D 20:00`. Las dos cosas juntas producian el error mas grave
  // posible en este portal — mostrar logins de otro dia como si fueran de hoy:
  //
  //   - Si el exportador todavia no capturo el dia, `max(fecha)` es AYER. El
  //     2026-10-02 a las 10:11 am: `max(fecha)` = 2026-10-01, y el portal
  //     pintaba de verde a 25 personas con 42,75 h de AYER como si hubieran
  //     trabajado hoy. Medido en vivo, no es hipotesis.
  //   - Despues de las 8:01 pm, `max(fecha)` sigue siendo HOY de calendario,
  //     cuyas horas de 20:01 en adelante ya pertenecen al dia NUEVO. Tambien
  //     se sumaban al dia que estaba cerrando.
  //
  // El dia D abarca `D-1 20:01 -> D 20:00`. El unico dia de calendario cuyas
  // horas caen ENTERAS dentro de esa ventana es D (00:00 -> 20:00 de D). La cola
  // de D-1 (20:01 -> 23:59) tambien esta dentro, pero va soldada a las horas de
  // 00:00 -> 20:00 de ese mismo dia de calendario, que SI son del dia anterior:
  // no hay dato horario con que separarlas, y meterlas seria exactamente el
  // error que se quiere evitar. Por eso solo se usa D, y lo que no se puede
  // medir se dice en pantalla en vez de rellenarse con el dia vecino.
  //
  // Como solo se mira el dia en curso, nunca se muestran horas de un dia ya
  // cerrado: un dia D deja de ser visible a las 20:01, justo cuando su parte de
  // las 20:00 en adelante pasa a pertenecer al siguiente.
  const idxPodio = new Map<string, PodioHoyRow>();
  for (const p of podioHoy) {
    if (p.fecha !== fecha) continue; // <- el corte
    idxPodio.set(normalizarNombre(p.nombre), p);
  }

  // Que dia hay disponible de verdad, para poder decirlo en vez de mostrar
  // ceros mudos que se leen como "el equipo no trabajo".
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

  // --- Semana de racha en curso (domingo 20:01 -> domingo 20:00) -----------
  const semana = ventanaSemana(ahora);

  // Las filas de `daily` vienen etiquetadas por la FECHA DE CALENDARIO del
  // snapshot, no por el dia operativo. Por eso el recorte de arriba no puede
  // usar `fecha` tal cual: despues de las 8:01 pm `fecha` ya es la clave de
  // MANANA, y comparar `d.fecha > fecha` dejaria pasar las filas de manana
  // (todavia no existen) pero, sobre todo, haria que el informe de un dia nuevo
  // arrancara sin las horas que se produjeron hasta las 8 pm del dia que acaba
  // de cerrar.
  //
  // El tope es `hoy` de calendario: nunca mas alla del dia real, nunca menos.
  const hoyCalendario = claveCaracas(ahora);
  const topeHoras = hoyCalendario > fecha ? hoyCalendario : fecha;

  const idxSemana = new Map<string, { horas: number; dias: number }>();
  const idxQcHoy = new Map<string, number>();
  for (const d of daily) {
    const k = normalizarNombre(d.nombre);
    if (d.fecha === hoyCalendario) {
      idxQcHoy.set(k, numeroSeguro(d.qc_efectivo));
    }
    // Se corta en `topeHoras`: el informe no puede sumar horas de dias que
    // todavia no pasaron.
    if (d.fecha < semana.inicio || d.fecha > topeHoras) continue;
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
    // Una fila de CHECK-OUT (fuente 'whatsapp_salida') NO cuenta como check-in:
    // la persona aviso que salio, pero no declaro horas. Incluirla inflaria el
    // % de cumplimiento, porque sumaria al numerador sin sumar al denominador.
    // Como senal de "reporto en el grupo" sigue valiendo, asi que la tarjeta la
    // muestra igual.
    const tieneCheckin = Boolean(inf?.checkin_at) && !esFilaSalida(inf);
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
      // Sin captura de horas del dia, un rojo solo significa "no hay dato", no
      // "no entro". Se marca para que el informe no lo cuente como incidencia.
      sinConfirmar: !tieneHoras && !tieneCheckin && !capturaHoy.hay,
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
    rojosSinConfirmar: rojos.filter((f) => f.sinConfirmar).length,
    horasHechas,
    horasHechasReportaron: horasHechasDeReportaron,
    horasProyectadas,
    tareasProyectadas,
    conCheckin: conCheckin.length,
    cumplenMetaDiaria: filas.filter((f) => f.horasHoy >= META_DIARIA_HORAS).length,
    cumplenMetaSemanal: filas.filter((f) => f.horasSemana >= META_SEMANAL_HORAS).length,
    // En riesgo = ni trabajando 5h TODOS los dias que quedan de la semana llega
    // a las 25h. Es la alerta que el informe existe para dar. El predicado vive
    // en enRiesgoSemanal() para que el listado del drill-down use esta MISMA
    // regla y no haya forma de que el numero y la lista se contradigan.
    enRiesgoSemanal: filas.filter((f) => enRiesgoSemanal(f, diasRestantes)).length,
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

  return { filas, kpis, supervisores, diasRestantes, captura: capturaHoy };
}

/**
 * ============================================================================
 * CORTES: el drill-down de los KPI ("¿y QUIÉNES son?")
 * ============================================================================
 * Cada tarjeta de la franja de arriba es un numero sin nombre. Al ver "Meta 5h
 * hoy: 31" lo que el supervisor necesita no es volver a contar 31, es la LISTA
 * de esas 31 personas: es el dato que va al grupo y el que decide a quien
 * presionar hoy.
 *
 * Cada clave declara tres cosas: quienes pertenecen al grupo, en que orden se
 * leen y por que (la `regla`, que se muestra en pantalla). El tablero, el chip
 * de filtro y el modal consumen ESTA MISMA funcion, de modo que el numero de la
 * tarjeta y las filas del listado salen del mismo predicado: si divergieran,
 * "31" y la lista de 31 serian dos verdades distintas y nadie lo notaria hasta
 * que el nombre no estuviera en el reporte.
 *
 * `contraparte` es el salto del "si" al "no" (los 31 que llegaron / los que
 * faltan) sin volver a la franja: es la pregunta que sigue a la anterior.
 */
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
  | "riesgo";

export type OrdenCorte =
  | "horasHoyDesc"
  | "horasHoyAsc"
  | "horasSemanaDesc"
  | "horasSemanaAsc";

export interface DescripcionCorte {
  clave: ClaveCorte;
  /** Etiqueta corta: chip del filtro y encabezado del modal. */
  titulo: string;
  /** La regla en palabras, para que el listado nunca sea una caja negra. */
  regla: string;
  /**
   * Descendente = el mejor primero, que es lo que se quiere perseguir.
   * Ascendente = el peor primero, que es lo que hay que corregir.
   */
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
          "quedan fuera no se evaluan hoy.",
        orden: "horasHoyDesc",
        coincide: () => true,
      };
    case "conLogin":
      return {
        clave,
        titulo: "Con login",
        regla:
          "Mandaron check-in en el grupo o el portal les registró horas > 0 hoy. Las " +
          "dos señales cuentan: quien produjo pero no avisó sí entró a trabajar.",
        orden: "horasHoyDesc",
        coincide: (f) => f.semaforo === "verde",
        contraparte: { clave: "sinLogin", etiqueta: "Ver los que no registraron" },
      };
    case "sinLogin":
      return {
        clave,
        titulo: "Sin login",
        regla: "No hay ningún registro de entrada hoy. Son las incidencias del día.",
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
  }
}

/**
 * Filtra y ordena las filas de un corte. Ordena por la metrica del corte y
 * desempata por la otra, para que la lista sea estable: a igualdad de horas de
 * hoy manda el que va mas atras en la semana, que es el que hay que empujar.
 */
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
    }
  });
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

/**
 * `informe_diario.fuente` de una fila que viene de un CHECK-OUT (salida).
 *
 * El grupo manda entradas y salidas. La salida dice "terminé a las 11 y
 * llevaba 2 horas", NO "iba a trabajar 4": no hay proyeccion que guardar. Se
 * guarda aparte para que la persona no desaparezca del dia, pero `tieneCheckin`
 * NO la cuenta: sumarla al grupo "proyectado" con 0 horas declaradas meteria en
 * el numerador del % de cumplimiento a alguien sin denominador, que es
 * exactamente como un % de cumplimiento se infla solo.
 */
export const FUENTE_SALIDA = "whatsapp_salida";

/** La fila viene de un CHECK-OUT: se guardo, pero no es una proyeccion. */
export function esFilaSalida(inf: InformeDiaRow | undefined | null): boolean {
  return Boolean(inf?.checkin_at) && inf?.fuente === FUENTE_SALIDA;
}

