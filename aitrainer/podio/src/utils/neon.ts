import { EquipoMember, ReferralStat } from "../types";

export interface LightLevel {
  key: "off" | "cyan" | "violet" | "gold";
  name: string;
  tag: string;
  rate: number;
  hex: string;
  hexSoft: string;
  text: string;
  border: string;
  bgSoft: string;
  cardBg: string;
  barGradient: string;
  badge: string;
}

export function getNeonLevel(horas: number): LightLevel {
  if (horas >= 160) {
    return {
      key: "gold",
      name: "ÉLITE",
      tag: "Matriz Entrenada al 100%",
      rate: 2.8,
      hex: "#F59E0B",
      hexSoft: "rgba(245,158,11,0.18)",
      text: "text-amber-700",
      border: "border-amber-200",
      bgSoft: "bg-amber-50",
      cardBg: "bg-gradient-to-b from-amber-50/80 to-white",
      barGradient: "from-amber-400 via-yellow-400 to-orange-400",
      badge: "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-200",
    };
  }
  if (horas >= 140) {
    return {
      key: "violet",
      name: "NIVEL 2+",
      tag: "Núcleo Holográfico",
      rate: 2.5,
      hex: "#8B5CF6",
      hexSoft: "rgba(139,92,246,0.16)",
      text: "text-violet-700",
      border: "border-violet-200",
      bgSoft: "bg-violet-50",
      cardBg: "bg-gradient-to-b from-violet-50/80 to-white",
      barGradient: "from-violet-500 via-indigo-400 to-purple-500",
      badge: "bg-violet-600 text-white shadow-sm shadow-violet-200",
    };
  }
  if (horas >= 100) {
    return {
      key: "cyan",
      name: "NIVEL 1",
      tag: "Visores Encendidos",
      rate: horas > 100 ? 2.5 : 2.0,
      hex: "#0284C7",
      hexSoft: "rgba(2,132,199,0.14)",
      text: "text-blue-700",
      border: "border-blue-200",
      bgSoft: "bg-blue-50",
      cardBg: "bg-gradient-to-b from-blue-50/80 to-white",
      barGradient: "from-blue-500 via-sky-400 to-cyan-500",
      badge: "bg-blue-600 text-white shadow-sm shadow-blue-200",
    };
  }
  return {
    key: "off",
    name: "EN CARGA",
    tag: "Bot en Reposo · Tarifa base $2.00/h",
    rate: 2.0,
    hex: "#64748B",
    hexSoft: "rgba(100,116,139,0.12)",
    text: "text-slate-600",
    border: "border-slate-200",
    bgSoft: "bg-slate-100",
    cardBg: "bg-white",
    barGradient: "from-slate-300 to-slate-400",
    badge: "bg-slate-200 text-slate-700",
  };
}

/**
 * Tarifa por hora según las horas producidas:
 *   100h o menos        → $2.00/h
 *   más de 100h a 159h  → $2.50/h
 *   160h o más          → $2.80/h
 */
export function getRate(horas: number): number {
  if (horas >= 160) return 2.8;
  if (horas > 100) return 2.5;
  return 2.0;
}

/**
 * Horas netas del mes corriente: a las horas_aprobadas acumuladas se les
 * resta prev_month cuando tiene un valor numérico mayor a 0.
 *   prev_month NULL / "" / "0"  →  devuelve las horas sin cambios.
 * Es exactamente la misma regla que aplica getPago(), expuesta como helper
 * para que también la use getCompensationInfo() de utils/compensation.ts.
 */
export function getNetHours(horas: number, prevMonth: string | null | undefined = null): number {
  const prev = parseFloat(prevMonth || "0") || 0;
  return prev > 0 ? Math.max(0, horas - prev) : horas;
}

/**
 * HORAS DEL MES CORRIENTE de un miembro del equipo: `horas_aprobadas − prev_month`.
 *
 * Es el ÚNICO punto de verdad para el número de horas que se pinta en pantalla.
 * Cualquier vista que muestre "horas de un agente" debe usar este helper en vez
 * de parsear `horas_aprobadas` por su cuenta: esa columna es ACUMULADA e incluye
 * todo el mes anterior (prev_month), por lo que mostrarla cruda infla el valor
 * (ej: 41.9h acumuladas con prev_month=18.33 → 23.57h del mes).
 *
 * Recibe la fila completa para que sea imposible olvidar `prev_month`.
 */
export function getHorasMes(
  member: Pick<EquipoMember, "horas_aprobadas" | "prev_month"> | null | undefined
): number {
  if (!member) return 0;
  return getNetHours(
    parseFloat(member.horas_aprobadas || "0") || 0,
    member.prev_month
  );
}
/**
 * Pago por horas trabajadas del mes corriente.
 * Si prevMonth no es NULL, se resta del total de horas_aprobadas
 * para que el ingreso refleje solo las horas del mes actual.
 */
export function getPago(horas: number, prevMonth: string | null | undefined = null): number {
  const prev = parseFloat(prevMonth || "0") || 0;
  const netHours = prev > 0 ? Math.max(0, horas - prev) : horas;
  return netHours * getRate(netHours);
}

/**
 * Calcula el bono por referidos ($20 por cada referido que supere 100h)
 * emparejando el nombre del agente con la tabla de referralStats
 */
export function getReferralBonus(nombre: string, referralStats: ReferralStat[]): {
  bonus: number;
  count: number;
} {
  const firstName = nombre.split(" ")[0].toLowerCase();
  const matched = referralStats.find(
    (s) =>
      nombre.toLowerCase().includes(s.referrerName.split(" ")[0].toLowerCase()) ||
      s.referrerName.toLowerCase().includes(firstName)
  );
  if (!matched) return { bonus: 0, count: 0 };
  return {
    bonus: matched.bonusTotal,
    count: matched.referidosCalificados,
  };
}

/**
 * Ingreso total = Pago por Horas (mes corriente) + Bono Referidos
 * Si prevMonth no es NULL, getPago resta esas horas antes de calcular.
 */
export function getIngresoTotal(horas: number, nombre: string, referralStats: ReferralStat[], prevMonth: string | null | undefined = null): number {
  return getPago(horas, prevMonth) + getReferralBonus(nombre, referralStats).bonus;
}

/**
 * Próximo desbloqueo de tarifa a partir de las horas ACUMULADAS de la fila.
 *
 * Igual que getPago(), descuenta prev_month antes de comparar contra los
 * umbrales de 100h/160h: si comparara contra horas_aprobadas crudas, un agente
 * con 41.9h acumuladas y 18.33h de prev_month (23.57h reales del mes) vería el
 * tramo de 101h como si ya estuviera más cerca/lejos de lo que realmente está.
 */
export function getNextUnlock(horas: number, prevMonth: string | null | undefined = null): {
  nextAt: number | null;
  nextRate: number | null;
  faltan: number;
  extraGain: number;
} {
  const horasMes = getNetHours(horas, prevMonth);
  const hoy = getPago(horas, prevMonth);
  if (horasMes <= 100) {
    return { nextAt: 101, nextRate: 2.5, faltan: 101 - horasMes, extraGain: 101 * 2.5 - hoy };
  }
  if (horasMes < 160) {
    return { nextAt: 160, nextRate: 2.8, faltan: 160 - horasMes, extraGain: 160 * 2.8 - hoy };
  }
  return { nextAt: null, nextRate: null, faltan: 0, extraGain: 0 };
}

export const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);

/**
 * Nombre corto para mostrar: primer nombre completo + inicial del segundo nombre.
 * Ej: "Gerson Rodríguez"                    -> "Gerson R"
 *     "Leandra victoria Hernández"          -> "Leandra v"
 *     "Keisy Alexandra Palacios Guilarte"   -> "Keisy A"
 */
export function nombreCorto(nombre: string): string {
  const parts = (nombre || "").trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0)}`;
}
