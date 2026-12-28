export type MemberTier = 0 | 1 | 2;
/**
 * Rango dentro de la familia Tier 2 para un mes dado (ver utils/tierEstado.ts).
 *  - "base"  : Tier 2 normal ($2.00/2.50/3.00/3.50 por tramo).
 *  - "pro"   : ascendió cerrando ≥ 115h estando en Tier 2 (misma tarifa).
 *  - "elite" : era Pro y cerró ≥ 115h (misma tarifa).
 */
export type RangoTier = "base" | "pro" | "elite";

export interface EquipoMember {
  nombre: string;
  horas_aprobadas: string | null;
  no_aprobadas: string | null;
  supervisor: string | null;
  flag: string | null;
  updated_at?: string;
  suppervisot_id?: string | null;
  prev_month?: string | null;
  /**
   * Tier EFECTIVO del mes activo: el que define la tarifa y el badge. Se
   * recalcula automáticamente con las horas del mes cerrado (utils/tierEstado.ts)
   * a partir del roster (`tierBase`) y, cuando existe, de la fila de
   * podio_tier_mes del mes. Es el campo que leen calcPago/getPago/badges.
   */
  tier?: MemberTier;
  /**
   * Tier del ROSTER en Supabase (get_podio_equipo). Es la fuente de las HORAS
   * y de los datos de contacto: un agente degradado a Tier 1 sigue contando
   * sus horas Tier 2 (ya las trabajó), y un ascendido a Tier 2 sigue
   * contando solo sus horas Tier 1 hasta que tenga datos TTAI.
   * Igual a `tier` cuando no hubo cambio de mes.
   */
  tierBase?: MemberTier;
  /** Rango Tier 2 del mes activo ("base" | "pro" | "elite"). Solo con tier=2. */
  tierRango?: RangoTier;
  /** Correo del roster (Tier 2 lo trae; Tier 1 puede venir null). */
  email?: string | null;
  /** Correo institucional del roster (cruce por email de referidos). */
  correo_institucional?: string | null;
  /** Emails adicionales que deben contribuir con datos TTAI a esta misma ficha (varios correos de TTAI → un mismo agente del podio). */
  emails?: string[];
  /** Clave estable que arma get_podio_equipo ("t1:<id>" / "t2:<uuid>"). */
  miembro_key?: string | null;
  /**
   * Id del registro en `recruits` (cuando el agente se registró por el
   * formulario de ingreso). Referidos: es el cruce más fijo posible —
   * cuando existe, manda sobre el nombre. La RPC get_podio_equipo lo expone
   * (migración 20261228180000_referidos_vinculacion).
   */
  recruit_id?: string | null;
  /** true si el miembro Tier 2 ya tenia su propio headmount al registrarse. */
  headmount_propio?: boolean;
  /**
   * Horas del mes de la fila Tier 2, cuando esta persona tambien existe en
   * Tier 1. La paga se calcula con estas, pero la racha/historial se conserva
   * del registro Tier 1 (ver utils/tiers.ts y utils/horas.ts).
   */
  tier2_horas_aprobadas?: string | null;
  tier2_no_aprobadas?: string | null;
  /**
   * Racha y meta del mes calculadas en el cliente desde las horas REALES por
   * dia de `daily_podio` (NUNCA vienen de Supabase como un campo). Se adjuntan
   * en App.tsx con `construirRachaDailyMap()` para que cualquier vista pueda
   * leer el estado sin recalcularlo.
   */
  racha?: RachaInfo | null;
  /**
   * Ajuste manual del mes en HORAS (no dinero). Se adjunta en App.tsx desde
   * get_podio_ajustes_manuales y se suma al pago del mes en getPago().
   * Null/undefined cuando el agente no tiene ajuste en el mes actual.
   */
  ajusteManual?: AjusteManual | null;

  /**
   * Excepcion de pago del mes (p. ej. pago mixto 21.6h a $2.50 y resto a
   * $3.50). Se adjunta en App.tsx desde get_podio_pago_overrides y SOLO existe
   * para la persona/mes configurados en Supabase. No modifica las horas.
   */
  pagoOverride?: PagoOverride | null;

  /**
   * Horas de Tier 1 (equipo_empowerlink / daily_podio fuente tier_1) del mes
   * corriente para miembros fusionados Tier 1 + Tier 2. Se adjunta en App.tsx
   * desde dailyRows filtradas por nombre y mes. Se pagan a TARIFA_BASE ($2.0/h)
   * en un desglose separado (ver getPago en utils/neon.ts).
   */
  horasTier1?: number;

  /**
   * Horas diarias Tier 2 del API (equipo_tier2_daily / get_podio_tier2_daily)
   * sumadas del mes corriente. Se adjunta en App.tsx desde tier2DailyRows
   * filtradas por nombre y mes. Es la fuente de las horas Tier 2 que definen
   * la tarifa/tramo (ver getHorasMes en utils/horas.ts). equipo_empowerlink es
   * la fuente principal (horasTier1) y el API la complementa (horasTier2Api).
   * Solo para miembros Tier 2.
   */
  horasTier2Api?: number;

  /**
   * Horas APROBADAS del mes corriente en public.equipo_ttai (API TTAI New Codes,
   * agrupadas por recorded_date). Se suman para todos los tiers (0, 1 y 2).
   */
  horasTtai?: number;

  /**
   * Horas APROBADAS del mes corriente en public.equipo_fieldmotion (MCP FieldMotion).
   * Se suman para todos los tiers (0, 1 y 2).
   */
  horasFieldmotion?: number;

  /**
   * Desglose por fuente del mes corriente (EmpowerLink, equipo_ttai,
   * equipo_fieldmotion y equipo_tier2_daily). `pendientes` y `rechazadas` son
   * solo informativas y no suman al total pagable ni a la racha.
   */
  horasFuentes?: HorasFuentesMes;

  /**
   * Días del mes corriente separados por fuente (Tier 1 vs Tier 2). Es la base
   * del libro mayor de conciliación (utils/conciliacion.ts): el EoD de Minute
   * solo refleja el Tier 1, así que las horas Tier 2 nunca se comparan contra
   * el EoD ni se suman dos veces. Se adjunta en App.tsx con
   * construirDiasMesMap().
   */
  diasMes?: DiaMes[];

  /**
   * Datos de Train Them AI (solo Tier 2) LEIDOS DESDE SUPABASE:
   * `ttai_contributors` (roster) y `ttai_rejected_recordings` (clips).
   * La Edge Function `tier2-partner` los sincroniza cada hora; el navegador
   * nunca llama la API de TTAI. Nunca se rellena para miembros Tier 1.
   */
  ttapi?: {
    accepted_hours: number;
    pending_hours: number;
    rejected_hours: number;
    total_hours: number;
    /** Horas aprobadas (delta del API) en la semana ISO en curso. */
    semanaEnCurso: number;
    /** Horas aprobadas (delta del API) en la semana ISO anterior. */
    semanaPasada: number;
    rejected_clips: TtapiRejectedClip[];
    feedback_rejected: string | null;
  } | null;

  /** Binance ID del agente (para pagos/facturación). */
  binance_id?: string | null;
  /** Alias camelCase para binance_id. */
  binanceId?: string | null;
  /** Binance ID del agente en Tier 2 (para pagos/facturación). */
  tier2_binance_id?: string | null;
  /** Alias camelCase para tier2_binance_id. */
  tier2_binanceId?: string | null;

  /** WhatsApp del agente (Tier 1). */
  whatsapp?: string | null;
  /** Teléfono del agente (Tier 1). */
  telefono?: string | null;
  /** Teléfono alternativo del agente (Tier 1). */
  phone?: string | null;
  /** WhatsApp del agente en Tier 2. */
  tier2_whatsapp?: string | null;
  /** Teléfono del agente en Tier 2. */
  tier2_telefono?: string | null;
  /** Tipo de contrato del agente (Tier 1). */
  tipo_contrato?: string | null;
  /** Tipo de contrato alternativo del agente (Tier 1). */
  contract_type?: string | null;
  /** Tipo de contrato del agente en Tier 2. */
  tier2_tipo_contrato?: string | null;
  /** Tipo de contrato alternativo del agente en Tier 2. */
  tier2_contract_type?: string | null;
}

/**
 * Un clip rechazado del API de Train Them AI
 * (GET /api/v1/partner/rejected-recordings).
 */
export interface TtapiRejectedClip {
  recording_id: string;
  file_name: string;
  duration_seconds: number | null;
  duration_hours: number | null;
  rejection_reason: string | null;
  rejection_code: string | null;
  reviewed_at: string | null;
}

/**
 * Ajuste manual de un agente en un mes determinado.
 * `ajuste_manual_monto` va en HORAS (p. ej. 24); `ajuste_manual_dolares` va en
 * DINERO (USD) y se suma directo al pago del mes sin tocar las horas.
 * Al menos uno de los dos va rellenado (el otro en 0).
 */
export interface AjusteManual {
  id: string;
  nombre: string;
  ajuste_manual_monto: number; // horas
  ajuste_manual_dolares: number; // dolares (USD)
  ajuste_manual_concepto: string;
  ajuste_manual_fecha: string; // 'YYYY-MM-DD'
  created_at?: string;
}

/**
 * Excepcion de pago mensual por persona (public.pagos_override_mensuales).
 * Las primeras `tramo1_horas` se pagan a `tramo1_tarifa`; el resto del mes a
 * `tramo2_tarifa`. Solo aplica al mes indicado.
 */
export interface PagoOverride {
  id: string;
  nombre: string;
  mes: string; // 'YYYY-MM'
  tramo1_horas: number;
  tramo1_tarifa: number;
  tramo2_tarifa: number;
  concepto: string;
}

export interface SupervisorStat {
  nombre: string;
  total_aprobadas: number;
  total_no_aprobadas: number;
  avg_aprobadas: number;
  total_miembros: number;
  ratio_aprobacion: number;
  miembros: EquipoMember[];
}

export type PerformanceTier = 'Apex Legend' | 'Elite Master' | 'Senior Pro' | 'Contender' | 'New Recruit';

export interface GamifiedStats {
  tier: PerformanceTier;
  puntos: number;
  nivel: number;
  color: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  connected: boolean;
  useLiveDb: boolean;
}

// --- NEW COMPENSATION SYSTEM ---
export type CompensationLevel = 0 | 1 | 2 | 3 | 4;

export interface CompensationInfo {
  level: CompensationLevel;
  label: string;
  subLabel: string;
  rate: number;
  payment: number;
  horas: number;
  nextLevelAt: number | null;
  progressPercent: number; // 0-100 to next level
  hoursToNext: number;
  color: {
    bg: string;
    border: string;
    text: string;
    badgeBg: string;
    glow: string;
    gradient: string;
  };
  emoji: string;
}

// --- RACHAS (semanas de 25h) Y SALARIO ---

/**
 * Fila cruda de public.equipo_snapshot vía RPC get_podio_snapshots().
 *
 * @deprecated El podio ya no lee snapshots: usa PodioDiaRow (daily_podio). Este
 * tipo queda porque portal-app/src/lib/racha.ts sigue consumiendo esa RPC, y
 * get_podio_snapshots / equipo_snapshot no se tocan hasta que el podio esté
 * verificado en producción (ver migración de retirada, Fase 4).
 */
export interface SnapshotRow {
  nombre: string;
  /** 'YYYY-MM-DD' (zona Caracas del exportador). */
  fecha: string;
  horas_aprobadas: string | null;
  /** Cuándo se insertó la fila en Supabase. Sirve para des-duplicar cuando
   *  el exportador corre múltiples veces por día. */
  created_at?: string | null;
}

/**
 * Fila de public.v_daily_podio vía RPC get_podio_daily(): las horas REALES de
 * un día (no acumuladas), más el desglose de QC y las ventanas móviles.
 *
 * A diferencia de SnapshotRow, `horas_del_dia` ya es el dato del día: no hay
 * que restar acumulados ni tolerar el desfase del exportador (~01:13).
 */
export interface HorasFuenteDetalle {
  aprobadas: number;
  pendientes: number;
  rechazadas: number;
  registros: number;
}

export interface HorasFuentesMes {
  empowerlink: number;
  ttai: HorasFuenteDetalle;
  fieldmotion: HorasFuenteDetalle;
  tier2Api: number;
}

/**
 * Fila diaria devuelta por get_podio_ttai_daily() o get_podio_fieldmotion_daily().
 * Ambas tablas comparten el mismo esquema base (email, nombre, fecha,
 * approved/pending/rejected hours & counts).
 */
export interface PodioEquipoFuenteDailyRow {
  nombre: string | null;
  email: string;
  /** 'YYYY-MM-DD' */
  fecha: string;
  approved_seconds?: number;
  pending_seconds?: number;
  rejected_seconds?: number;
  approved_hours: number;
  pending_hours: number;
  rejected_hours: number;
  approved_count?: number;
  pending_count?: number;
  rejected_count?: number;
  total_recordings?: number;
  amount_usd?: number;
  invite_code?: string | null;
  organization?: string | null;
}

export interface PodioDiaRow {
  nombre: string;
  /** 'YYYY-MM-DD' */
  fecha: string;
  horas_del_dia: number;
  /** Origen de la fila: 'tier_1' / 'empowerlink_ranking' (daily_podio),
   * 'tier_2' (equipo_tier2_daily), 'equipo_ttai' (TTAI New Codes) o
   * 'equipo_fieldmotion' / 'fieldmotion' (FieldMotion). */
  fuente?: 'tier_1' | 'tier_2' | 'empowerlink_ranking' | 'equipo_ttai' | 'equipo_fieldmotion' | 'fieldmotion' | (string & {});
  /** QC de ese día, ya resuelto (derivado de la RPC o del snapshot). */
  qc_efectivo: number;
  /** Último día con QC reportado para este agente (en toda la serie). */
  qc_ultima_fecha: string | null;
  /**
   * true cuando la fila viene de la RPC de EmpowerLink (backfill verificado)
   * y no del scraper legacy que raspaba el DOM.
   */
  verificado?: boolean;
  /**
   * Horas APROBADAS del día, según la RPC. `null` en las filas anteriores al
   * backfill: ahí no hay desglose y la racha cae a la producción como
   * estimación. No confundir con `horas_del_dia`, que es lo que se PAGA.
   */
  horas_aprobadas_dia?: string | number | null;
  /** Suma de horas_del_dia en los 14 días hasta esta fecha. */
  ventana_14d_calculada: number | null;
  /** Días con producción en esa misma ventana de 14. */
  dias_produccion_14d: number | null;
  /** Mediana entre quienes produjeron ese día (la referencia alcanzable). */
  mediana_activa_dia?: number | null;
  mediana_equipo_dia: number | null;
  total_equipo_dia: number | null;
  rank_dia: number | null;
  es_provisional: boolean;
  /** Email del contribuyente (solo en filas Tier 2). Se usa para cruzar con el roster del podio. */
  email?: string | null;
}

/**
 * Un día del mes ya separado por fuente.
 *
 * El EoD de Minute describe SOLO el Tier 1 (videos de Minute). Por eso la
 * conciliación compara el EoD únicamente contra `t1Producidas` y nunca contra
 * el total: sumar Tier 2 al total haría creer que un día con horas Tier 2 ya
 * está capturado cuando EmpowerLink (Minute) todavía no lo reportó.
 */
export interface DiaMes {
  /** 'YYYY-MM-DD' */
  fecha: string;
  /** Producidas Tier 1 (equipo_empowerlink / daily_podio fuente tier_1). */
  t1Producidas: number;
  /** Aprobadas Tier 1. null cuando la fila no trae desglose verificado. */
  t1Aprobadas: number | null;
  /** QC pendiente Tier 1. */
  t1Qc: number;
  /** Aprobadas Tier 2 (equipo_tier2_daily; su "producción" ya es aceptada). */
  t2Aprobadas: number;
  /** QC pendiente Tier 2. */
  t2Qc: number;
  /** Totales (Tier 1 + Tier 2), tal como se paga y se muestra. */
  producidas: number;
  aprobadas: number | null;
  qc: number;
  tieneT1: boolean;
  tieneT2: boolean;
}

/**
 * Totales del mes por agente vía RPC get_podio_mes().
 *
 * `mes_cubierto` es el campo de seguridad: daily_podio arranca cuando el
 * exportador arrancó (en producción, el 13/09), no el día 1. Mientras el mes
 * NO esté cubierto, `horas_mes` es un PISO y usarla para pagar recortaría el
 * sueldo de todo el equipo. El frontend solo la usa cuando mes_cubierto=true.
 */
export interface PodioMesRow {
  nombre: string;
  /** Suma de horas del ciclo (producción, aprobada + en QC). Fuente del PAGO. */
  horas_mes: number;
  /** QC pendiente del mes: derivado de la RPC si hay filas verificadas. */
  horas_qc: number;
  /** Suma de horas APROBADAS del mes. null si el mes no está verificado. */
  horas_aprobadas_mes: number | null;
  dias_produccion: number;
  cobertura_desde: string | null;
  dias_cubiertos: number;
  mes_cubierto: boolean;
  /** true si alguna fila del mes viene de la RPC de EmpowerLink. */
  verificado?: boolean;
}

/**
 * Fila de public.podio_tier_mes vía RPC get_podio_tier_mes(p_desde, p_hasta):
 * el tier efectivo calculado en la BD para cada mes (cron del día 1).
 * `nombre` viene tal cual de get_podio_equipo para que el frontend lo
 * cruce con normalizarNombre() igual que al resto de las fichas.
 */
export interface PodioTierMesRow {
  mes: string; // 'YYYY-MM'
  nombre: string;
  tier: MemberTier;
  rango: RangoTier;
  /** Horas del mes cerrado con las que se decidió el tier (null si sin datos). */
  horas_cierre: number | null;
  con_datos: boolean;
  calculado_en?: string;
}

/**
 * Una fila de public.podio_semanal vía RPC get_podio_semanal(): la foto
 * SEMANAL calculada por el rollup.
 *
 * RESPALDO, no fuente principal: el motor calcula las semanas desde las
 * filas diarias (lun→dom, 7 filas, sin solape — la misma fuente del total
 * del mes) y solo cae a esta tabla para semanas fuera de la ventana diaria,
 * validando que la fila venga en la ventana corregida (fecha_inicio en
 * lunes y ≥7 días registrados). Una fila vieja dom→dom de 8 días se ignora:
 * contaba dos veces la jornada del sábado 20:01 → domingo 20:00 (cierre de
 * una semana y fila inicial de la siguiente), porque cada fila diaria YA es
 * una jornada completa. La verificación de sep-2026 que "justificaba" las
 * 8 filas comparaba acumulados del portal entre instantes (dom 20:01 →
 * dom 20:00), no suma de filas etiquetadas por fecha de cierre.
 */
export interface PodioSemanalRow {
  /** Domingo de CIERRE de la semana ('YYYY-MM-DD'). Clave de la semana. */
  semana: string;
  nombre: string;
  /** Lunes: primera fila diaria de la semana (su jornada abre el domingo 20:01). */
  fecha_inicio: string;
  /** Domingo de cierre (20:00). */
  fecha_fin: string;
  /** Suma de horas_del_dia en la ventana lun→dom (7 filas). */
  horas_producidas: number;
  /** Suma de lo aprobado en la ventana lun→dom (7 filas). Es la que da el verde. */
  horas_aprobadas: number;
  /**
   * Residual sin aprobar de la ventana: producidas − aprobadas, con piso en 0.
   * OJO: ese residual mezcla horas EN REVISIÓN de QC con horas ya RECHAZADAS;
   * no se puede afirmar que todo está "esperando QC". La UI lo rotula
   * "sin aprobar". `null` = SIN DATO (no es cero).
   */
  horas_en_espera_qc: number | null;
  /** Filas diarias que caen en la ventana (7 en una semana completa). */
  dias_registrados: number;
  dias_con_produccion: number;
  dias_con_aprobacion: number;
  mejor_dia: number | null;
  mejor_fecha: string | null;
  calculado_at?: string | null;
}

/**
 * Agregado por semana del equipo vía RPC get_podio_semanal_resumen().
 * Alimenta el encabezado de RachaResumen sin sumar 149 objetos en el cliente.
 */
export interface PodioSemanalResumenRow {
  semana: string;
  fecha_inicio: string;
  fecha_fin: string;
  agentes: number;
  horas_producidas: number;
  horas_aprobadas: number;
  horas_en_espera_qc: number;
  /** Agentes que alcanzaron 25h PRODUCIDAS: el criterio de verde del podio. */
  agentes_verdes: number;
  /** Cuántos de esos ya tienen 25h APPROVED (el resto espera QC). */
  agentes_verdes_aprobadas: number;
  agentes_con_qc: number;
}

/**
 * Rango semanal en el que se evalúa la racha (domingo 20:01 → domingo 20:00).
 *
 * OJO con la distinción que causó el bug de diciembre 2026:
 *  - `inicio`/`fin` son los INSTANTES de borde (domingos).
 *  - Las FILAS de daily_podio de esta semana son `desdeFilas`..`hastaFilas`
 *    (lunes→domingo, 7 filas). Sumar inicio..fin inclusive son 8 filas y
 *    duplica la jornada del domingo de cierre.
 */
export interface RangoSemana {
  /** 'YYYY-MM-DD' del domingo de apertura (20:01). */
  inicio: string;
  /** 'YYYY-MM-DD' del domingo de cierre (20:00). */
  fin: string;
  /** Primera fila diaria de la semana: el lunes (= inicio + 1). */
  desdeFilas: string;
  /** Última fila diaria de la semana: el domingo de cierre (= fin). */
  hastaFilas: string;
  cierraMs: number;
  abreMs: number;
}

/** Una semana ya cerrada, con las horas computadas para la racha. */
export interface SemanaRacha {
  /**
   * Primera fila diaria mostrada de la semana ('YYYY-MM-DD'). En una semana
   * completa es el LUNES; en un recorte mensual (primera semana del mes) es
   * el día 1 del mes. Nunca el domingo de apertura: esa fila pertenece a la
   * semana anterior.
   */
  inicio: string;
  /** Última fila mostrada: el domingo de cierre (o el fin del recorte del mes). */
  fin: string;
  /** true en el recorte de la semana en curso dentro del mes (todavía abierta). */
  enCurso?: boolean;
  /** Domingo de cierre de la semana completa a la que pertenece este recorte. */
  cierreSemana?: string;
  /** Aprobadas de la semana COMPLETA lun→dom, cuando difiere del recorte. */
  horasSemanaCompleta?: number | null;
  /**
   * Horas APROBADAS de la semana. Es la que se compara contra la meta de 25h:
   * el agente cumple la meta con las horas que tiene aprobadas (lo que se
   * cobra), igual que el pago y la racha.
   */
  horas: number;
  /**
   * Horas PRODUCIDAS del rango mostrado (lo que el agente realmente trabajó,
   * según el rollup o las horas diarias). Es solo desglose: el verde se
   * decide ÚNICAMENTE con las aprobadas (`horas` ≥ 25), igual que el pago.
   */
  producidas?: number | null;
  /** true si la semana (completa) alcanzó ≥25h APROBADAS. */
  cumple: boolean;
  evaluable: boolean;
  /** El cierre se leyó del valor en vivo (aún sin snapshot del lunes). */
  preliminar: boolean;
  /** Se contabilizó por suma de deltas diarios (cambio de mes / correcciones). */
  porDeltas: boolean;
  /** true si el domingo de cierre de esta semana cae en el mes actual. */
  esDelMes: boolean;
  /** true si la fila viene de podio_semanal (foto oficial del rollup). */
  desdeTabla?: boolean;
  /**
   * Horas APROBADAS de la semana, cuando el dato existe. `null` cuando la
   * semana no es evaluable: se distingue de 0 real igual que hace QC.
   * Coincide con `horas` cuando la racha se mide sobre aprobadas.
   */
  horasAprobadas?: number | null;
  /** QC pendiente de esa semana cerrada. `null` = sin dato de QC. */
  qc?: number | null;
  /** Días con producción (>0) dentro de la ventana. */
  diasConProduccion?: number;
  /** Mejor día de esa semana. `null`/`undefined` cuando no hubo producción. */
  mejorDia?: number | null;
  /** Fecha del mejor día. */
  mejorFecha?: string | null;
}

/** Estado diario dentro de la semana en curso (para la racha diaria). */
export interface DiaRacha {
  /** 'YYYY-MM-DD' */
  fecha: string;
  /** Producción del día (Tier 1 + Tier 2). Histórico: la rejilla ya muestra aprobadas. */
  horas: number;
  /** Aprobadas del día (Tier 1 + Tier 2), con respaldo a producción si no hay desglose. */
  aprobadas?: number | null;
  /**
   * Aprobadas SOLO Tier 1. Es contra esta cifra que se mide lo que el EoD
   * aporta: Minute no graba el trabajo Tier 2, así que comparar contra el total
   * escondería horas pendientes de sincronizar.
   */
  aprobadasT1?: number | null;
  /** Producidas SOLO Tier 1, para aislar la diferencia del EoD. */
  producidasT1?: number;
  esHoy: boolean;
  esFuturo: boolean;
  /** Horas de ese día esperando aprobación de QC. */
  qc?: number;
  /** No hay datos cargados para ese día (el exportador no corrió). */
  sinDatos?: boolean;
}

/** Desglose de QC de la semana en curso. */
export interface QcInfo {
  /** Horas en QC de la semana en curso. */
  horasSemana: number;
  /** 'YYYY-MM-DD' del último día con QC reportado, o null si nunca hubo. */
  ultimaFecha: string | null;
  /**
   * El QC está viejo: el exportador no reporta desde hace más de un día. Es la
   * señal para avisar "QC desactualizado al {fecha}" en vez de mostrar un 0
   * que parece "no produjo nada".
   */
  desactualizado: boolean;
}

/** Ficha de calidad de empowerlink_calidad, una por miembro del equipo. */
export interface CalidadFicha {
  data_id: string;
  nombre: string;
  categoria: string;
  /** Contexto de la ficha (qué se evalúa). */
  contexto: string | null;
  /** Número del aviso actual. */
  avisos_numero: number | null;
  /** Límite de avisos. */
  avisos_limite: number | null;
  /** Fecha de expiración del aviso ('YYYY-MM-DD'). */
  aviso_expira: string | null;
  /** Mensaje/feedback del cliente. */
  aviso_cliente: string | null;
  /** Detalle de mejora sugerido. */
  detalle_mejora: string | null;
  /** Tendencia: 'empeorando' u otro. */
  tendencia: string | null;
}

/** Resumen de produccion de una ventana (dia/semana/mes) guardado en datos_qa. */
export interface EodQaSummary {
  sessions: number;
  videos: number;
  minutes: number;
  approvedMinutes: number;
  rejectedMinutes: number;
  pendingMinutes: number;
  approvedVideos: number;
  rejectedVideos: number;
  pendingVideos: number;
  approvedCount: number;
  rejectedCount: number;
  pendingCount: number;
  tasks: number;
  flagged: number;
}

/** Metas personales del agente en el panel EoD (eod_metas_usuario). */
export interface EodGoals {
  daily: number;
  weekly: number;
  monthly: number;
  usar_meta_personal: boolean;
}

/**
 * Ultimo snapshot EoD de un agente (RPC get_podio_eod).
 * `datos_qa` guarda los resumenes diario/semanal/mensual calculados por el
 * Worker; las columnas planas son el resumen del dia.
 */
export interface EodSnapshot {
  fecha: string;
  created_at: string;
  email_minute: string;
  agente_nombre: string | null;
  estado_aprobado_hoy: string;
  minutos_grabados: number;
  videos_subidos: number;
  sesiones_grabadas: number;
  tareas_distintas: number;
  marcados_rechazados: number;
  datos_qa: {
    source?: string;
    windows?: Record<string, { start: string; end: string }>;
    daily?: EodQaSummary;
    weekly?: EodQaSummary;
    monthly?: EodQaSummary;
    orgs?: string[];
    debug?: unknown[];
  } | null;
  goals?: EodGoals | null;
}

/**
 * Dia de EoD dentro de la semana en curso (RPC get_podio_eod_semana).
 *
 * Sirve para rellenar el semanario del Podio cuando EmpowerLink todavia no
 * capturo ese dia: el EoD ya sabe cuantas horas se reportaron y cuantas se
 * rechazaron, y se pinta `validas` en azul hasta que llegue el dato real.
 */
export interface EodSemanaDia {
  /** 'YYYY-MM-DD' (fecha calendario de Venezuela del snapshot). */
  fecha: string;
  /** Horas grabadas reportadas en el EoD ese dia. */
  grabadas: number;
  /** Horas rechazadas reportadas en el EoD ese dia. */
  rechazadas: number;
  /** grabadas - rechazadas: lo que se pinta en azul. */
  validas: number;
}

export interface RachaInfo {
  /** ¿Cumple la meta semanal HOY? Es visual: NO define la tarifa (ver utils/tarifas.ts). */
  enRacha: boolean;
  /** Semanas cerradas consecutivas con 25h+ (la cadena de la racha). */
  semanasEnRacha: number;
  historialSuficiente: boolean;
  estadoSemana: "racha" | "sin-racha" | "sin-datos";

  // --- Semana en curso ---
  semana: RangoSemana;
  /**
   * Horas APROBADAS de la semana. Es lo que compara contra `metaSemanal`: la
   * meta de 25h se cumple con las horas que el agente tiene aprobadas (lo que
   * termina cobrando), igual que el pago (ver utils/horas.ts). El QC pendiente
   * se muestra aparte en `horasSemanaAprobadas` vs `horasSemana` cuando divergen.
   */
  horasSemana: number;
  /**
   * Horas APROBADAS de la semana, cuando el dato existe. Se muestra aparte
   * porque es lo que el agente va a cobrar. Cuando la fila no está verificada
   * coincide con `horasSemana` (se usa la producción como mejor estimación).
   */
  horasSemanaAprobadas: number | null;
  metaSemanal: number;
  faltanSemana: number;
  pctSemana: number;
  evaluableSemana: boolean;

  // --- Racha diaria ---
  horasHoy: number;
  metaDiaria: number;
  promedioDiario: number;
  ritmoNecesario: number;
  objetivoHoy: number;
  diasTranscurridos: number;
  diasRestantes: number;
  requiereFinDeSemana: boolean;
  dias: DiaRacha[];

  /**
   * Días consecutivos con producción, contando hacia atrás desde hoy. Es la
   * racha "visible" (diaria), distinta de la cadena de semanas verdes.
   */
  rachaDias: number;

  // --- QC ---
  qc: QcInfo;
  /** Horas rechazadas (no_aprobadas) de equipo_empowerlink, acumuladas. */
  horasRechazadas: number;
  /** Ficha de calidad de empowerlink_calidad (aviso_cliente, categoria, etc.). */
  calidad: CalidadFicha | null;
  /**
   * Horas del mes en espera de QC. Con el mes verificado es
   * producidas − aprobadas − rechazadas (nunca negativo): las rechazadas ya no
   * esperan nada, y antes se contaban aquí como si siguieran pendientes. Sin
   * verificar, es el saldo de QC que reporta la RPC.
   */
  horasMesQc: number;
  /**
   * Horas PRODUCIDAS del mes (suma de horas_del_dia en get_podio_mes). `null`
   * cuando el agente no tiene fila de mes. Es la base del PAGO (`horasMes`): la
   * planilla paga producción, no aprobadas. Las aprobadas van en
   * `horasMesAprobadas` y son solo desglose.
   */
  horasMesProducidas: number | null;
  /**
   * Horas APROBADAS del mes, cuando el mes está verificado contra la RPC de
   * EmpowerLink. null si no hay dato verificado: en ese caso el frontend no
   * debe mostrar un número de aprobadas porque sería inventado.
   */
  horasMesAprobadas: number | null;
  /** true si el mes tiene filas verificadas contra la RPC. */
  verificado: boolean;
  /** true si la semana cerraría en verde al aprobarse lo que está sin aprobar. */
  cumpleProyectado: boolean;
  /**
   * true si la semana en curso llegaría a 25h APROBADAS cuando se apruebe lo
   * que hoy está sin aprobar. La UI lo muestra con barra amarilla: el verde
   * no está consolidado hasta que se apruebe.
   */
  rachaPendienteAprobacion: boolean;
  /** Suma aprobada + residual sin aprobar de la semana en curso (= producidas). */
  horasSemanaProyectado: number;

  // --- Mes / verdes ---
  verdes: number;
  verdesMeta: number;
  semanasCerradas: SemanaRacha[];
  /** Semanas CERRADAS del mes (recortes mensuales, ver bucketsMes). */
  semanasMes: SemanaRacha[];
  /**
   * RECORTES DEL MES ACTIVO, de la más reciente a la más antigua.
   *
   * Las semanas lun→dom INTERSECTADAS con el mes calendario [01, fin de mes]:
   * la primera semana puede empezar el día 1 (recortada) y la última puede
   * terminar el último día del mes aunque su domingo de cierre ya sea del mes
   * siguiente (incluye la semana EN CURSO recortada a hoy, con `enCurso`).
   *
   * INVARIANTE (exigida por negocio): los recortes PARTICIONAN el mes — cada
   * día del mes cae en exactamente uno — así que la suma de sus horas
   * aprobadas es el total aprobado del mes a hoy, y la de producidas es el
   * total producido del mes a hoy, calculado desde las MISMAS filas diarias.
   * Es lo que pinta "Rachas pasadas" para que la suma cuadre siempre.
   */
  bucketsMes: SemanaRacha[];
  /** 'YYYY-MM' al que pertenecen los bucketsMes (mes de hoy en Caracas). */
  mesBuckets: string;
  /** Semanas cerradas dentro de bucketsMes (denominador de verdes del mes). */
  semanasCerradasMes: number;
  /** Suma de aprobadas de bucketsMes: total aprobado del mes a hoy. */
  horasMesBucketsAprobadas: number;
  /** Suma de producidas de bucketsMes: total producido del mes a hoy. */
  horasMesBucketsProducidas: number;

  /**
   * HISTORIAL COMPLETO de rachas, de la más reciente a la más antigua.
   * [0] es la semana EN CURSO (preliminar); el resto son semanas completas
   * lun→dom ya cerradas. Se calcula desde las filas diarias (fuente única,
   * la misma del total del mes); podio_semanal solo respalda semanas que las
   * filas diarias ya no alcanzan.
   */
  historial: SemanaRacha[];

  /** Máximo de semanas verdes seguidas de todo el historial. */
  mejorRacha: number;
  /** Semanas verdes cerradas contadas en todo el historial. */
  totalVerdes: number;
  /** Semanas evaluables en todo el historial (denominador del %). */
  totalEvaluadas: number;
  /** % de semanas evaluables que fueron verdes, 0-100. */
  pctCumplimiento: number;

  horasMes: number;
  /**
   * true cuando las horas del mes vienen de get_podio_mes (fila real en
   * daily_podio), false cuando se usaron el acumulado vivo como respaldo.
   *
   * Distingue "tiene fila y su suma es 0" de "no tiene fila": en el primer caso
   * hay que pagar 0, en el segundo hay que caer al acumulado. Sin este flag,
   * utils/horas.ts no podría elegir bien y pagaría de más a quien esté en 0.
   */
  mesConDatos: boolean;
  metaMensual: number;
  metaMensualAlcanzada: boolean;

  /** Texto corto para la tarjeta ("Cierra el dom 20/09 a las 8:00 pm"). */
  cierraTexto: string;
}

/** Resultado del cálculo del pago de horas aprobadas. */
export interface PagoInfo {
  horas: number;
  enRacha: boolean;
  /** Tier con el que se calculo el pago (1 por defecto). */
  tier: MemberTier;
  metaAlcanzada: boolean;
  /** $/h de las primeras 100h del mes (o tarifa única Tier 2). */
  tarifaBase: number;
  horasBase: number;
  pagoBase: number;
  horasExcedente: number;
  tarifaExcedente: number;
  pagoExcedente: number;
  pagoTotal: number;
  /** pagoTotal / horas (0 si aún no hay horas). */
  tarifaEfectiva: number;
  /** Horas de Tier 1 (equipo_empowerlink) pagadas a $2.00/h. Solo > 0 en miembros fusionados Tier 1 + Tier 2. */
  horasTier1: number;
  /** Pago de las horas de Tier 1: horasTier1 × $2.00/h. */
  pagoTier1: number;
}

// --- RECRUITS & REFERRALS ---
export interface Recruit {
  id: string;
  full_name: string;
  phone_model?: string | null;
  status?: string | null;
  created_at?: string;
  refer_id?: string | null;
  estado?: string | null;
  municipio?: string | null;
  // Mock hours for demo / bonus calculation
  horas_aprobadas_mock?: number;
  // Optional link to equipo member
  linked_equipo_nombre?: string | null;
  // Correos del registro (exponidos por get_podio_recruits desde la
  // migración 20261228180000_referidos_vinculacion): permiten el cruce
  // por email en la vinculación de referidos.
  email?: string | null;
  minute_email?: string | null;
}

export interface ReferralStat {
  referrerId: string;
  referrerName: string;
  referrerFullName: string;
  totalReferidos: number;
  referidosCalificados: number; // >=51h en el mes
  bonusTotal: number; // $0.20 x horas de referidos calificados
  horasCalificadas: number; // suma de horas del mes de referidos >=51h
  tarifaPorHora: number; // 0.20
  umbralHoras: number; // 51
  referidos: Recruit[];
  bonusPotential: number;
}
