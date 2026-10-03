/**
 * Tipos del portal Informe Diario de Rendimiento.
 *
 * Las fuentes de datos y su forma real (verificada contra el proyecto en vivo
 * el 2026-09-29) estan documentadas arriba de cada interface, porque cada una
 * tiene una trampa distinta:
 *
 *   equipo_empowerlink  -> RPC get_informe_roster()   (RLS: anon necesita RPC)
 *   podio_hoy           -> .from() directo            (VISTA publica para anon)
 *   v_daily_podio       -> RPC get_podio_daily()      (jsonb, no SETOF)
 *   informe_diario      -> RPC get_informe_rango()    (jsonb, no SETOF)
 *   minute_scrapper     -> RPC get_minute_dia()       (jsonb, RLS lo cierra a anon)
 */

import type { MinuteDia } from "./lib/minute";

/**
 * Fila de public.equipo_empowerlink via RPC get_informe_roster().
 *
 * Devuelve la tabla COMPLETA con `elegible` + `motivo_exclusion`, no solo los
 * elegibles: hace falta poder decir en pantalla "71 de 156" y por que quedan
 * fuera los otros 85.
 */
export interface AgenteRoster {
  nombre: string;
  supervisor: string | null;
  suppervisot_id: string | null;
  /** 'activo' | 'en proceso' | 'inactivo' | 'debe entregar headmount' | null */
  estado: string | null;
  /** 'entregado' | 'por_enviar' | null */
  head_mount: string | null;
  /**
   * true = head_mount 'entregado' Y estado no inactivo / no "debe entregar
   * headmount". Lo calcula el servidor; el cliente NO lo recalcula.
   */
  elegible: boolean;
  /** Texto listo para pantalla cuando elegible = false ("headmount por_enviar"). */
  motivo_exclusion: string | null;
  /** Viene NULL si el agente no es elegible (el RPC oculta el contacto). */
  whatsapp: string | null;
  correo_institucional: string | null;
  participante_id: string | null;
  buzon_creado: boolean | null;
  clave_lista: boolean | null;
  que_falta: string | null;
  horas_aprobadas: string | null;
  no_aprobadas: string | null;
  prev_month: string | null;
  updated_at: string | null;
}

/**
 * Fila de public.podio_hoy. Es una VISTA y anon la lee sin RPC (verificado:
 * HTTP 206, Content-Range 0-0/154).
 *
 * OJO: la vista solo contiene las filas de HOY (en la fecha del ultimo
 * snapshot). Para las horas de la semana se usa get_podio_daily, no esta.
 */
export interface PodioHoyRow {
  nombre: string;
  /** 'YYYY-MM-DD' */
  fecha: string;
  horas_del_dia: number | string;
  rank_dia: number | null;
  personas_activas_dia: number | null;
  mediana_equipo_dia: number | string | null;
  mediana_activa_dia: number | string | null;
  ratio_vs_mediana_activa_dia: number | string | null;
  delta_vs_mediana_dia: number | string | null;
  promedio_ventana_14d: number | string | null;
  promedio_periodo_sitio: string | null;
  ratio_periodo_sitio: string | null;
  clasificacion: string | null;
  /** true mientras el dia esta en curso (el snapshot aun no es definitivo). */
  es_provisional: boolean | null;
}

/**
 * Fila de public.v_daily_podio via RPC get_podio_daily(p_dias): las horas
 * REALES de un dia (no acumuladas). Es lo que permite medir la meta semanal de
 * 25h sin depender de podio_hoy, que solo habla de hoy.
 */
export interface PodioDiaRow {
  nombre: string;
  /** 'YYYY-MM-DD' */
  fecha: string;
  horas_del_dia: number | string;
  qc_efectivo?: number | string | null;
  /** Horas aprobadas del dia (null = fila previa al backfill). */
  horas_aprobadas_dia?: number | string | null;
  qc_ultima_fecha?: string | null;
  verificado?: boolean | null;
  es_provisional?: boolean | null;
}

/**
 * Una posicion de "Asesor Comercial NNN" con su actividad de Minute del dia, via
 * RPC get_minute_dia(p_fecha) (jsonb). Ver src/lib/minute.ts para la regla de
 * mapeo por numero.
 *
 * OJO: `minutos` NO son horas trabajadas. Son minutos de video producido, y el
 * scraper solo corre de 06:00 a 21:00 (America/Caracas), asi que es un minimo,
 * nunca el total del dia.
 */
export type MinuteDiaRow = MinuteDia;

/** Fila de public.informe_diario via RPC get_informe_rango() (jsonb). */
export interface InformeDiaRow {
  fecha: string;
  /** Nombre canonico de equipo_empowerlink. */
  agente: string;
  /** Como lo escribio la persona en el grupo ("florimelda", "Daymir Rojas"). */
  recolector_raw: string | null;
  hora_inicio: string | null;
  horas_proyectadas: number | string | null;
  tareas_proyectadas: number | null;
  checkin_at: string | null;
  fuente: string;
  justificacion: string | null;
  justificacion_at: string | null;
  justificacion_by: string | null;
  created_at: string;
  updated_at: string;
}

// --- Check-in parseado -----------------------------------------------------

/** Un bloque de mensaje ya leido, antes de saber a quien pertenece. */
export interface CheckinCrudo {
  /** Nombre tal cual lo escribio la persona. */
  recolector: string;
  horaInicio: string | null;
  horasProyectadas: number | null;
  tareasProyectadas: number | null;
  /** Fecha declarada en el mensaje ('YYYY-MM-DD'), si se pudo leer. */
  fechaDeclarada: string | null;
  /** Quien mando el mensaje en el grupo (suele ser el supervisor). */
  remitente: string | null;
  /** Hora del mensaje segun WhatsApp, tal cual ("8:17 a. m."). */
  horaMensaje: string | null;
  /** El texto crudo del bloque, para poder mostrarlo si hay dudas. */
  crudo: string;
  /** Campos del check-in que faltaban. Vacio = bloque completo. */
  faltantes: string[];
  /**
   * El mensaje es un CHECK-OUT (salida) y no un CHECK-IN.
   *
   * El grupo manda los dos. Un check-out NO lleva "tiempo proyectado" (lleva
   * "tiempo total invertido"), asi que tratado como check-in guardaria las
   * horas proyectadas de esa persona en NULL: un dato que SI existe se
   * borraria del parte y el % de cumplimiento del dia caeria sin motivo.
   */
  esCheckOut: boolean;
}

export type EstadoResolucion = "resuelto" | "ambiguo" | "desconocido";

/** Un check-in crudo ya cruzado contra el equipo. */
export interface CheckinResuelto extends CheckinCrudo {
  estado: EstadoResolucion;
  /** Nombre canonico; null cuando estado != 'resuelto'. */
  agente: string | null;
  /** Candidatos reales del equipo cuando estado = 'ambiguo'. */
  candidatos: string[];
  /** 0 = exacto, 1 = sin tildes, 2 = subconjunto, 3 = una palabra. */
  nivel: number | null;
}

// --- Vista final -----------------------------------------------------------

export type Semaforo = "verde" | "rojo";

/**
 * Estado de la captura de HORAS del dia del informe.
 *
 * Existe porque `daily_podio` la etiqueta el exportador externo por fecha de
 * calendario, y el dia del informe corre de `D-1 20:01` a `D 20:00`. Cuando el
 * exportador todavia no capturo `D`, lo unico que hay son las horas de otro dia.
 * Antes el portal las usaba igual; ahora se excluyen y esto dice por que, para
 * que un tablero sin horas no se lea como "el equipo no trabajo".
 */
export interface CapturaHoy {
  /** El dia del informe tiene horas propias en la fuente. */
  hay: boolean;
  /** Clave del dia del informe ('YYYY-MM-DD'), la que se busca. */
  fecha: string;
  /**
   * Ultima clave de calendario realmente disponible, si hay alguna. Solo para
   * poder decirla en pantalla ("lo último disponible es del 1/10"); NUNCA se usa
   * para rellenar las horas de hoy.
   */
  ultimaDisponible: string | null;
  /** El exportador marco la captura del dia como en curso. */
  provisional: boolean;
}

/** Una tarjeta del tablero: un agente elegible con todo cruzado. */
export interface FilaAgente {
  nombre: string;
  supervisor: string;
  estado: string;
  /** Verde = hizo login hoy (check-in o produccion). Rojo = no aparecio. */
  semaforo: Semaforo;
  /** El check-in llego hoy. */
  tieneCheckin: boolean;
  /** podio_hoy le asigna horas > 0 hoy. */
  tieneHoras: boolean;
  /** Horas reales de hoy (podio_hoy). */
  horasHoy: number;
  /** Horas que dijo que iba a trabajar (check-in). */
  horasProyectadas: number | null;
  tareasProyectadas: number | null;
  horaInicio: string | null;
  /** Hora a la que entro el check-in (ISO), para ordenar y auditar. */
  checkinAt: string | null;
  /** Como lo escribio en el grupo. */
  recolectorRaw: string | null;
  /** justificacion del dia (informe_diario). */
  justificacion: string | null;
  justificacionAt: string | null;
  /** Horas acumuladas de la semana de racha en curso (domingo 20:01 -> hoy). */
  horasSemana: number;
  /** Dias de la semana en curso con produccion > 0. */
  diasSemana: number;
  /** Dias de los ultimos 7 en que NO mando check-in (para ver reincidencia). */
  diasSinCheckin7: number;
  /** Ranking del dia en podio_hoy (rank_dia), si lo trae. */
  rankHoy: number | null;
  /** Horas de QC pendiente de hoy, si el dato existe. */
  qcHoy: number | null;
  /** true si podio_hoy lo marca provisional (dia en curso). */
  provisional: boolean;
  /**
   * El rojo NO se puede confirmar: no hay horas del dia para affirmar que esta
   * persona no entro.
   *
   * Ocurre cuando el exportador todavia no capturo el dia (`CapturaHay.hay`
   * = false). Pinta igual de rojo porque no hay nada mejor que pintar, pero el
   * informe lo cuenta aparte y la pantalla lo avisa: dar por ausente a 51
   * personas sin ningun dato de produccion es inventar la incidencia mas grave
   * que tiene este portal.
   */
  sinConfirmar: boolean;
  whatsapp: string | null;

  // --- Minute (quinta fuente, get_minute_dia) --------------------------------
  //
  // Solo se rellena para las filas que son un marcador "Asesor Comercial NNN" Y
  // ademas tienen una cuenta de Minute que coincida por numero. El resto queda
  // en null, que es distinto de 0: null = no hay dato para esta persona,
  // 0 = hay dato y no produjo. Ver lib/minute.ts.

  /**
   * Minutos de video produzido HOY en Minute, o null si esta fila no tiene
   * cuenta de Minute.
   *
   * NO son horas trabajadas: el scraper solo corre de 06:00 a 21:00 Caracas,
   * asi que es un minimo del dia, no el total.
   */
  minuteMinutos: number | null;
  /** Videos subidos hoy, o null si no hay dato. */
  minuteVideos: number | null;
  /** Videos marcados (flagged) hoy, o null si no hay dato. */
  minuteFlagged: number | null;
  /** Videos aprobados hoy, o null si no hay dato. */
  minuteAprobados: number | null;
  /** Etiqueta con la que Minute llama a esta posicion ("Asesor Comercial 14"). */
  minuteLabel: string | null;
}

/** Agregados del dia que alimentan la cabecera y el informe. */
export interface Kpis {
  fecha: string;
  /** Agentes elegibles (los que el informe evalua). */
  total: number;
  verdes: number;
  rojos: number;
  /** Agentes que dejaron justificacion escrita. */
  rojosJustificados: number;
  /** Agentes que NO dejaron justificacion todavia. */
  rojosSinJustificar: number;
  /**
   * De los `rojos`, cuantos NO se pueden confirmar.
   *
   * Es 0 siempre que haya captura de horas del dia. Cuando el exportador aun no
   * capturo, vale `rojos`: el informe no puede afirmar que esas personas no
   * entraron, solo que no hay dato. Por eso el reporte de WhatsApp lista las
   * incidencias como "sin dato" en vez de darlas por ausentes.
   */
  rojosSinConfirmar: number;
  /** Suma de horas reales de hoy. */
  horasHechas: number;
  /**
   * Horas hechas SOLO por los agentes que declararon check-in. Es el numerador
   * honesto del "% de cumplimiento": comparar lo hecho por TODOS contra lo
   * proyectado por 16 inflaria el porcentaje y taparia a quien hay que mirar.
   */
  horasHechasReportaron: number;
  /** Suma de horas proyectadas declaradas en los check-ins. */
  horasProyectadas: number;
  /** Tareas proyectadas declaradas hoy. */
  tareasProyectadas: number;
  /** Cuantos declararon check-in (denominador de los porcentajes). */
  conCheckin: number;
  /** Agentes que alcanzaron la meta diaria de 5h. */
  cumplenMetaDiaria: number;
  /** Agentes que alcanzaron la meta semanal de 25h. */
  cumplenMetaSemanal: number;
  /** Agentes que NO llegaran a 25h esta semana ni con los 5h de hoy. */
  enRiesgoSemanal: number;
  /**
   * Horas que le faltan SUMADAS al equipo para que cada uno llegue a 25h esta
   * semana (max(0, 25 - horasSemana) por agente).
   *
   * Existe porque `enRiesgoSemanal` esta en 0 casi toda la semana: con 6 dias
   * por delante, empezar hoy a 5h/dia SI alcanza para 25h, asi que "en riesgo"
   * no dice nada hasta el jueves. El deficit si: el martes ya se ve que al
   * equipo le faltan 1.775 h, y ese es el numero que dispara la conversacion.
   */
  deficitSemanal: number;
  /** Horas que le faltan al equipo para la meta diaria de 5h por agente. */
  brechaDiaria: number;
  /** Meta diaria del equipo completa (total x 5h). */
  metaDiariaTotal: number;
  /** Proyectado vs hecho: hecho / proyectado x 100 (0 si no proyectaron). */
  pctCumplimiento: number;
  /** Excluidos del roster y por que (para explicar el denominador). */
  excluidosInactivo: number;
  excluidosDebeEntregar: number;
  excluidosSinHeadmount: number;
  /** Cuantos agentes tiene el roster completo. */
  rosterTotal: number;

  // --- Minute ---------------------------------------------------------------
  //
  // Aislados del resto a proposito: son de otra naturaleza (minutos de video, no
  // horas del portal) y mezclarlos con `horasHechas` haria que un numero que
  // viene de otra fuente se leyera como si fuera del mismo reloj.

  /** false si get_minute_dia no respondio: entonces estos 5 valen 0 y no se pintan. */
  minuteOk: boolean;
  /** Cuentas de Minute con actividad hoy. */
  minuteConActividad: number;
  /** Cuentas de Minute que existen para hoy (con o sin actividad). */
  minuteCuentas: number;
  /** Suma de minutos de video de las cuentas con actividad. */
  minuteMinutos: number;
  /** Videos marcados hoy entre todas las cuentas. */
  minuteFlagged: number;
}

/** Fila agregada por supervisor para el informe. */
export interface FilaSupervisor {
  supervisor: string;
  total: number;
  verdes: number;
  rojos: number;
  horasHechas: number;
  horasProyectadas: number;
  /** % de verdes sobre total. */
  pctCheckin: number;
}

