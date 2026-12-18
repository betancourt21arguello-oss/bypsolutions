import type { MemberTier, RangoTier } from "../types";
import { META_T2_HORAS, UMBRAL_T2_PRO } from "./tarifas";

/**
 * ============================================================================
 * ESTADO DE TIER DEL MES — sistema automático de cambios de tarifa
 * ============================================================================
 *
 * El tier del ROSTER (Supabase, get_podio_equipo) es estático: no refleja el
 * cierre de cada mes. Este módulo calcula el tier EFECTIVO del mes activo a
 * partir de las horas del mes cerrado, con reglas fijas e infalibles:
 *
 *   REGLAS (horas = horas del mes cerrado, mismo criterio que la paga:
 *   aprobadas Tier 1 + aprobadas Tier 2 (TTAI) + ajuste manual en horas):
 *
 *   · Tier 0            → sin transiciones (se conserva).
 *   · Sin datos del mes → se conserva el estado anterior (miembro nuevo o mes
 *                         sin registro: nunca se degrada "a ciegas").
 *   · Tier 1            → con ≥ 101h cierra como Tier 2; si no, sigue Tier 1.
 *                         (Aunque haga >115h: de Tier 1 se sube primero a
 *                         Tier 2; Pro recién estando ya en Tier 2.)
 *   · Tier 2            → < 101h cierra como Tier 1 (pierde la familia);
 *                         ≥ 115h asciende a Tier 2 Pro;
 *                         101–114h se mantiene en Tier 2.
 *   · Tier 2 Pro        → < 101h cierra como Tier 1;
 *                         ≥ 115h asciende a Tier 2 Elite;
 *                         101–114h se mantiene Pro.
 *   · Tier 2 Elite      → < 101h cierra como Tier 1;
 *                         ≥ 101h se mantiene Elite.
 *
 *   Los ascensos/descensos aplican SIEMPRE para el mes que inicia (nunca a
 *   mitad de mes). La tarifa no cambia con Pro/Elite: siguen en el tramo
 *   101+ ($3.50/h). Ver utils/tarifas.ts.
 *
 * RESOLUCIÓN (resolverEstadoMes), en orden de prioridad:
 *   1. Fila de `podio_tier_mes` del mes activo (la calcula el cron de la BD):
 *      es el estado exacto con historia completa → se usa tal cual.
 *   2. Si no hay fila del mes activo: se parte de la última fila disponible
 *      de la ventana (M-1..M-3) y se aplica la transición de cada mes
 *      siguiente hasta el mes activo (exacto mientras la BD tenga historia).
 *   3. Sin ninguna fila: se siembra con el tier del ROSTER antes de la
 *      ventana y se camina la ventana local (M-3, M-2, M-1).
 *
 * La ventana local cubre 3 meses: los estados convergen en 1–3 meses (ver
 * tests), de modo que el sembrado con el roster es exacto en la práctica.
 */

/** Rango dentro de la familia Tier 2 para un mes dado. */
export type { RangoTier };

export interface EstadoTier {
  tier: MemberTier;
  rango: RangoTier;
}

/** Cierre de un mes para un miembro: ¿hubo datos y a cuántas horas. */
export interface CierreMes {
  conDatos: boolean;
  horas: number;
}

/** Meses que se retroceden para reconstruir el estado (M-3, M-2, M-1). */
export const VENTANA_MESES = 3;

/** Estado que asigna el roster de Supabase (sin transiciones aplicadas). */
export function estadoDeRoster(tier: MemberTier | null | undefined): EstadoTier {
  const t: MemberTier = tier === 0 ? 0 : tier === 2 ? 2 : 1;
  return { tier: t, rango: "base" };
}

/**
 * Transición de un estado al mes siguiente según las horas del mes cerrado.
 * Fun pura: misma entrada → misma salida, sin dependencias externas.
 */
export function proximoEstado(prev: EstadoTier, cierre: CierreMes): EstadoTier {
  // Tier 0: tarifa plana, fuera del sistema de ascensos.
  if (prev.tier === 0) return prev;
  // Sin datos del mes cerrado: se conserva el estado (miembro nuevo, mes sin
  // registro). Nunca se degrada sin evidencia de un cierre real.
  if (!cierre.conDatos) return prev;

  const horas = Math.max(0, cierre.horas);

  if (prev.tier === 1) {
    // De Tier 1 solo se sube a Tier 2 (nunca directo a Pro), con la meta de 101h.
    return horas >= META_T2_HORAS ? { tier: 2, rango: "base" } : prev;
  }

  // Familia Tier 2: por debajo de la meta de 101h se pierde el tier.
  if (horas < META_T2_HORAS) return { tier: 1, rango: "base" };

  if (prev.rango === "base" && horas >= UMBRAL_T2_PRO) {
    return { tier: 2, rango: "pro" };
  }
  if (prev.rango === "pro" && horas >= UMBRAL_T2_PRO) {
    return { tier: 2, rango: "elite" };
  }
  // Se conserva el rango mientras se mantenga la meta de 101h.
  return prev;
}

/**
 * Cierre de un mes a partir de sus fuentes.
 *
 *   horas = aprobadas Tier 1 del mes (get_podio_mes.horas_aprobadas_mes)
 *         + aprobadas Tier 2 del mes (deltas diarios TTAI)
 *         + aprobadas FieldMotion del mes (equipo_fieldmotion via MCP)
 *         + ajuste manual del mes en horas (los ajustes en dólares no suman
 *           horas; se pagan tal cual, igual que en getHorasMes).
 *
 * `conDatos` es true si existe ALGÚN registro en el mes (fila en get_podio_mes,
 * filas diarias TTAI —aunque sumen 0—, filas FieldMotion o ajuste manual).
 */
export function cierreMes(p: {
  hayFilaMes: boolean;
  horasAprobadasMes: number | null | undefined;
  ttaiFilas: number;
  ttaiHoras: number;
  fieldmotionFilas?: number;
  fieldmotionHoras?: number;
  hayAjuste: boolean;
  ajusteHoras: number;
}): CierreMes {
  const fmFilas = p.fieldmotionFilas ?? 0;
  const conDatos = p.hayFilaMes || p.ttaiFilas > 0 || fmFilas > 0 || p.hayAjuste;
  const t1 = p.hayFilaMes ? Math.max(0, p.horasAprobadasMes ?? 0) : 0;
  const t2 = p.ttaiFilas > 0 ? Math.max(0, p.ttaiHoras) : 0;
  const fm = fmFilas > 0 ? Math.max(0, p.fieldmotionHoras ?? 0) : 0;
  const ajuste = p.hayAjuste ? p.ajusteHoras : 0;
  return { conDatos, horas: Math.max(0, t1 + t2 + fm + ajuste) };
}

/** 'YYYY-MM' del mes anterior al indicado (con salto de año). */
export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  if (!a || !m) return mes;
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

/**
 * Ventana de meses anteriores al mes activo, de más antiguo a más reciente.
 * Ej. activo 2026-12 → ['2026-09', '2026-10', '2026-11'].
 */
export function ventanaMeses(mesActivo: string, n = VENTANA_MESES): string[] {
  const salida: string[] = [];
  let m = mesActivo;
  for (let i = 0; i < n; i++) {
    m = mesAnterior(m);
    salida.unshift(m);
  }
  return salida;
}

/**
 * Tier efectivo del mes activo.
 *
 * @param mesActivo      'YYYY-MM' del mes que se está viendo.
 * @param rosterTier     tier del roster (Supabase) de la ficha.
 * @param filasDb        filas de podio_tier_mes por mes ('YYYY-MM' → estado).
 *                       Puede venir vacío (migración aún no aplicada).
 * @param cierres        cierre de cada mes de `ventana` (mismo orden).
 * @param ventana        meses de la ventana, de más antiguo a más reciente
 *                       (ver ventanaMeses()).
 */
export function resolverEstadoMes(p: {
  mesActivo: string;
  rosterTier: MemberTier | null | undefined;
  filasDb: Map<string, EstadoTier>;
  cierres: CierreMes[];
  ventana: string[];
}): EstadoTier {
  const roster = estadoDeRoster(p.rosterTier);

  // 1) La BD ya calculó el mes activo: es la fuente exacta.
  const filaActiva = p.filasDb.get(p.mesActivo);
  if (filaActiva) return filaActiva;

  // 2) Última fila disponible en la ventana: se camina hacia adelante desde
  //    ella (la fila del mes X es el estado que entra a X, así que se aplica
  //    la transición de X en adelante).
  let estado: EstadoTier = roster;
  let inicio = 0;
  for (let i = p.ventana.length - 1; i >= 0; i--) {
    const fila = p.filasDb.get(p.ventana[i]);
    if (fila) {
      estado = fila;
      inicio = i;
      break;
    }
  }
  // Sin ninguna fila: la semilla es el roster ANTES de la ventana (inicio 0).

  for (let i = inicio; i < p.ventana.length; i++) {
    const cierre = p.cierres[i];
    if (!cierre) continue;
    estado = proximoEstado(estado, cierre);
  }
  return estado;
}

/** Nombre completo para mostrar: "Tier 2 Pro", "Tier 2 Elite", etc. */
export function labelEstado(estado: EstadoTier): string {
  if (estado.tier === 0) return "Tier 0";
  if (estado.tier === 1) return "Tier 1";
  if (estado.rango === "elite") return "Tier 2 Elite";
  if (estado.rango === "pro") return "Tier 2 Pro";
  return "Tier 2";
}

/** Forma corta para badges apretados. */
export function labelCortoEstado(estado: EstadoTier): string {
  if (estado.tier === 0) return "T0";
  if (estado.tier === 1) return "T1";
  if (estado.rango === "elite") return "T2 ELITE";
  if (estado.rango === "pro") return "T2 PRO";
  return "T2";
}

/** ¿El estado es de la familia Tier 2 (Pro/Elite incluidos)? */
export function esFamiliaTier2(estado: EstadoTier): boolean {
  return estado.tier === 2;
}
