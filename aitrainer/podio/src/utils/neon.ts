import { EquipoMember, MemberTier, PagoInfo, ReferralStat, SupervisorStat } from "../types";
import {
  calcPago,
  getMetaT2Horas,
  getT2Cortes,
  getT2Nivel,
  getTarifaExcedente,
  getTarifaTier2,
  META_MENSUAL_HORAS,
  TARIFA_BASE,
  TARIFA_RACHA,
} from "./tarifas";
import { getHorasMes, getHorasMesTier1 } from "./horas";
import { nombreVisible } from "./nombre";
import { normalizarNombre } from "./racha";
import { coincideReferidor } from "./referrals";

// getNetHours / getHorasMes viven en utils/horas.ts (los usa también
// utils/racha.ts, que no puede depender de este archivo sin crear un ciclo).
// Se re-exportan aquí porque varios componentes ya los importan de "./neon".
export { getHorasMes, getNetHours, parseHoras } from "./horas";

export interface LightLevel {
  key: "off" | "racha" | "meta" | "t2_1" | "t2_2" | "t2_3" | "t2_4";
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

/**
 * Nivel VISUAL del androide (tarjetas, badges y barra de progreso).
 * No decide cuánto se cobra: eso lo calcula `calcPago` y depende SOLO de las
 * horas del mes (ver utils/tarifas.ts). Aquí la racha solo cambia el color y
 * la animación.
 *   Tier 2: 4 niveles de $2.00/2.50/3.00/3.50 por hora.
 *   Tier 0: tarifa plana $2.00/h.
 *   100h+ del mes  → META ALCANZADA: robot iluminado. $2.50/h + $3.33/h extra.
 *   con racha      → RACHA: robot motivadísimo (nunca en reposo), verde.
 *   sin racha      → EN CARGA: bot en reposo. $2.00/h hasta llegar a 100h.
 */
export function getNeonLevel(
  horas: number,
  enRacha = false,
  tier: MemberTier = 1,
  periodo?: string | null
): LightLevel {
  if (tier === 2) {
    const nivel = getT2Nivel(horas, periodo);
    const tarifa = getTarifaTier2(horas, periodo);
    if (nivel <= 0) {
      return {
        key: "off",
        name: "SIN HORAS",
        tag: "Tier 2 · $0/h",
        rate: 0,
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
    if (nivel === 4) {
      return {
        key: "t2_4",
        name: "TIER 2 · NIVEL 4",
        tag: `$ ${tarifa.toFixed(2)}/h · tarifa máxima`,
        rate: tarifa,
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
    if (nivel === 3) {
      return {
        key: "t2_3",
        name: "TIER 2 · NIVEL 3",
        tag: `$ ${tarifa.toFixed(2)}/h`,
        rate: tarifa,
        hex: "#8B5CF6",
        hexSoft: "rgba(139,92,246,0.16)",
        text: "text-violet-700",
        border: "border-violet-200",
        bgSoft: "bg-violet-50",
        cardBg: "bg-gradient-to-b from-violet-50/80 to-white",
        barGradient: "from-violet-400 via-purple-400 to-fuchsia-500",
        badge: "bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-sm shadow-violet-200",
      };
    }
    if (nivel === 2) {
      return {
        key: "t2_2",
        name: "TIER 2 · NIVEL 2",
        tag: `$ ${tarifa.toFixed(2)}/h`,
        rate: tarifa,
        hex: "#10B981",
        hexSoft: "rgba(16,185,129,0.16)",
        text: "text-emerald-700",
        border: "border-emerald-200",
        bgSoft: "bg-emerald-50",
        cardBg: "bg-gradient-to-b from-emerald-50/80 to-white",
        barGradient: "from-emerald-400 via-teal-400 to-green-500",
        badge: "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-200",
      };
    }
    return {
      key: "t2_1",
      name: "TIER 2 · NIVEL 1",
      tag: `$ ${tarifa.toFixed(2)}/h`,
      rate: tarifa,
      hex: "#0284C7",
      hexSoft: "rgba(2,132,199,0.14)",
      text: "text-sky-700",
      border: "border-sky-200",
      bgSoft: "bg-sky-50",
      cardBg: "bg-gradient-to-b from-sky-50/80 to-white",
      barGradient: "from-sky-400 via-blue-400 to-cyan-500",
      badge: "bg-gradient-to-r from-sky-500 to-blue-500 text-white shadow-sm shadow-sky-200",
    };
  }

  if (tier === 0) {
    return {
      key: "off",
      name: "TIER 0 · BASE",
      tag: `Tarifa plana $${TARIFA_BASE.toFixed(2)}/h`,
      rate: TARIFA_BASE,
      hex: "#0284C7",
      hexSoft: "rgba(2,132,199,0.14)",
      text: "text-sky-700",
      border: "border-sky-200",
      bgSoft: "bg-sky-50",
      cardBg: "bg-gradient-to-b from-sky-50/80 to-white",
      barGradient: "from-sky-400 via-blue-400 to-cyan-500",
      badge: "bg-gradient-to-r from-sky-500 to-blue-500 text-white shadow-sm shadow-sky-200",
    };
  }

  if (horas >= META_MENSUAL_HORAS) {
    return {
      key: "meta",
      name: "META ALCANZADA",
      tag: `Matriz iluminada · $${TARIFA_RACHA.toFixed(2)}/h + $${getTarifaExcedente(periodo).toFixed(2)}/h por hora extra`,
      rate: TARIFA_RACHA,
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
  if (enRacha) {
    return {
      key: "racha",
      name: "RACHA",
      // OJO: la racha NO sube la tarifa. El texto lo dice explícitamente para
      // que nadie lea "en racha" y espere $2.50/h: el premium es la meta de
      // 100h, y con menos de eso se sigue cobrando la tarifa base.
      tag: "Racha activa · 25h semanales · tu tarifa no cambia",
      rate: TARIFA_BASE,
      hex: "#10B981",
      hexSoft: "rgba(16,185,129,0.16)",
      text: "text-emerald-700",
      border: "border-emerald-200",
      bgSoft: "bg-emerald-50",
      cardBg: "bg-gradient-to-b from-emerald-50/80 to-white",
      barGradient: "from-emerald-400 via-teal-400 to-green-500",
      badge: "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-200",
    };
  }
  return {
    key: "off",
    name: "EN CARGA",
    tag: "Bot en reposo · Sin racha · Tarifa base $2.00/h",
    rate: TARIFA_BASE,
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
 * Tarifa de las primeras 100h del mes (lo que se muestra como "$X/h"):
 *   $2.50/h al alcanzar la meta de 100h; $2.00/h por debajo, tenga o no racha.
 * En Tier 2 devuelve la tarifa única del tramo alcanzado.
 */
export function getRate(
  horas: number,
  enRacha = false,
  tier: MemberTier = 1,
  periodo?: string | null
): number {
  return calcPago(horas, enRacha, tier, periodo).tarifaBase;
}

/**
 * Suma un ajuste manual expresado en dolares al pago ya calculado, sin tocar
 * las horas ni las tarifas. Solo afecta a pagoTotal y tarifaEfectiva.
 */
function aplicarAjusteDolares(
  pago: PagoInfo,
  dolares: number,
  horas: number
): PagoInfo {
  if (!dolares || dolares <= 0) return pago;
  const total = pago.pagoTotal + dolares;
  return {
    ...pago,
    pagoTotal: total,
    tarifaEfectiva: horas > 0 ? total / horas : 0,
  };
}

/** Pago del mes de un miembro (horas del mes corriente, ya sin prev_month). */
export function getPago(
  member:
    | Pick<
        EquipoMember,
        | "horas_aprobadas"
        | "prev_month"
        | "racha"
        | "ajusteManual"
        | "tier"
        | "tierBase"
        | "tier2_horas_aprobadas"
        | "horasTier1"
        | "horasTier2Api"
        | "horasTtai"
        | "horasFieldmotion"
        | "pagoOverride"
      >
    | null
    | undefined,
  periodo?: string | null
): PagoInfo {
  if (!member) return calcPago(0, false, 1);
  // tier = tier EFECTIVO del mes: define la TARIFA y se recalcula solo al
  // cambiar de mes con las horas del mes cerrado (utils/tierEstado.ts).
  const tier = member.tier ?? 1;
  // tierBase = tier del ROSTER: define la FUENTE de horas. Un degradado a
  // Tier 1 sigue contando sus horas Tier 2 (ya las trabajó) y un ascendido
  // a Tier 2 sigue contando sus horas Tier 1 hasta tener datos TTAI.
  const tierBase = member.tierBase ?? tier;
  // Horas de Tier 1: usar valor adjuntado desde App.tsx (calculado desde
  // dailyRows filtradas por fuente tier_1), con respaldo a getHorasMesTier1().
  const horasTier1 = member.horasTier1 ?? getHorasMesTier1(member);
  const horasMes = getHorasMes(member);
  const ajusteHoras = member.ajusteManual?.ajuste_manual_monto ?? 0;
  const ajusteDolares = member.ajusteManual?.ajuste_manual_dolares ?? 0;
  // getHorasMes YA suma el ajuste en horas cuando tierBase === 2 (esa rama lo
  // incluye); en la rama Tier 1 no, así que se suma aquí. Así no se duplica
  // el ajuste cuando el tier efectivo y el del roster no coinciden.
  const horasPagables = tierBase === 2 ? horasMes : horasMes + ajusteHoras;

  // Miembro Tier 2 (fused o puro): TODAS las horas (equipo_empowerlink +
  // API + ajuste manual) se pagan a la tarifa Tier 2 según el tramo
  // alcanzado. No hay desglose separado ni tarifa base de $2.00/h.
  if (tier === 2) {
    const totalHoras = horasPagables;
    const override = member.pagoOverride;
    if (
      override &&
      Number(override.tramo1_horas) > 0 &&
      Number(override.tramo1_tarifa) > 0 &&
      Number(override.tramo2_tarifa) > 0
    ) {
      // Excepcion mensual (p. ej. Richard nov-2026): pago MIXTO, no tarifa
      // unica. Las primeras N horas a una tarifa y el resto a otra.
      //
      // TOPE INFALIBLE (ley de tarifas): un override JAMAS paga ni muestra una
      // tarifa superior al tramo que las horas del mes ya ganaron — $3.50/h
      // exige 101h, $3.00/h exige 81h, $2.50/h exige 51h. Si la fila guardada
      // dice mas (caso Luis Diaz dic-2026: 3.5 con <101h), se recorta al tope
      // legal. Ver utils/tarifas.ts getTarifaTier2.
      const topeTramo = getTarifaTier2(totalHoras, periodo);
      const t1 = Math.min(Number(override.tramo1_tarifa), topeTramo);
      const t2 = Math.min(Number(override.tramo2_tarifa), topeTramo);
      const horasBase = Math.min(totalHoras, Number(override.tramo1_horas));
      const horasExcedente = Math.max(0, totalHoras - horasBase);
      const pagoBase = horasBase * t1;
      const pagoExcedente = horasExcedente * t2;
      const pagoTotal = pagoBase + pagoExcedente + ajusteDolares;
      return {
        ...calcPago(totalHoras, member.racha?.enRacha ?? false, 2, periodo),
        horas: totalHoras,
        metaAlcanzada: totalHoras >= getMetaT2Horas(periodo),
        tarifaBase: t1,
        horasBase,
        pagoBase,
        horasExcedente,
        tarifaExcedente: t2,
        pagoExcedente,
        pagoTotal,
        tarifaEfectiva: totalHoras > 0 ? pagoTotal / totalHoras : 0,
        horasTier1,
        pagoTier1: 0,
      };
    }

    const pagoResult = calcPago(
      totalHoras,
      member.racha?.enRacha ?? false,
      2,
      periodo
    );
    return aplicarAjusteDolares(
      {
        ...pagoResult,
        horas: totalHoras,
        horasTier1,
        pagoTier1: 0,
      },
      ajusteDolares,
      totalHoras
    );
  }

  return aplicarAjusteDolares(
    calcPago(horasPagables, member.racha?.enRacha ?? false, tier, periodo),
    ajusteDolares,
    horasPagables
  );
}

/**
 * Calcula el bono por referidos ($0.20 x horas de cada referido con >=51h en el mes)
 * emparejando el nombre del agente con la tabla de referralStats
 */
export function getReferralBonus(nombre: string, referralStats: ReferralStat[]): {
  bonus: number;
  count: number;
} {
  const nombreNorm = normalizarNombre(nombre);
  const matched = referralStats.find((s) =>
    coincideReferidor(s.referrerName, nombreNorm)
  );
  if (!matched) return { bonus: 0, count: 0 };
  return {
    bonus: matched.bonusTotal,
    count: matched.referidosCalificados,
  };
}

/**
 * Ingreso total = pago por horas del mes + bono por referidos.
 * El pago depende solo de las horas del mes: la meta de 100h sube la tarifa a
 * $2.50/h. La racha no interviene en el cálculo (ver utils/tarifas.ts).
 */
export function getIngresoTotal(
  member:
    | Pick<
        EquipoMember,
        "nombre" | "horas_aprobadas" | "prev_month" | "racha" | "tier" | "tierBase" | "tier2_horas_aprobadas" | "horasTier2Api" | "horasTtai" | "horasFieldmotion"
      >
    | null
    | undefined,
  referralStats: ReferralStat[]
): number {
  if (!member) return 0;
  return getPago(member).pagoTotal + getReferralBonus(member.nombre, referralStats).bonus;
}

/**
 * Próximo hito de ingresos a partir de las horas del MES CORRIENTE.
 *
 * Tier 0: tarifa plana, sin siguiente tramo.
 * Tier 1: meta 100h ($2.50/h) y luego el tramo extra ($3.33/h).
 * Tier 2: umbrales 51 / 81 / 101 h; cada tramo recalcula el mes completo.
 *
 * `override` = pago especial del mes (pagos_override_mensuales). La promesa de
 * la UI nunca puede superar lo que el trato realmente paga:
 *   - Plano (t1 = t2): el techo corta la escalera — con techo $2.50, 40h
 *     promete "51h → $2.50" (sube de $2.00), pero con 60h ya no hay subida
 *     (nextAt = null): el tramo siguiente nunca supera el techo.
 *   - Mixto (t1 ≠ t2): sin promesa de tramos (el pago sale del desglose
 *     horasBase × t1 + resto × t2).
 */
export function getNextUnlock(
  horasMes: number,
  enRacha = false,
  tier: MemberTier = 1,
  periodo?: string | null,
  override?: { tramo1_tarifa: number; tramo2_tarifa: number } | null
): {
  nextAt: number | null;
  nextRate: number | null;
  faltan: number;
  extraGain: number;
} {
  if (tier === 2) {
    const horas = Math.max(0, horasMes);
    const pagoHoy = calcPago(horas, enRacha, 2, periodo);
    const nextAt = getT2Cortes(periodo).find((c) => c > horas) ?? null;

    if (override) {
      const techo = Math.max(override.tramo1_tarifa, override.tramo2_tarifa);
      const plano = override.tramo1_tarifa === override.tramo2_tarifa;
      if (!plano || nextAt == null) {
        return { nextAt: null, nextRate: null, faltan: 0, extraGain: 0 };
      }
      const actual = Math.min(getTarifaTier2(horas, periodo), techo);
      const siguiente = Math.min(getTarifaTier2(nextAt, periodo), techo);
      if (siguiente <= actual + 1e-9) {
        return { nextAt: null, nextRate: null, faltan: 0, extraGain: 0 };
      }
      return {
        nextAt,
        nextRate: siguiente,
        faltan: nextAt - horas,
        extraGain: Math.max(0, (siguiente - actual) * horas),
      };
    }

    if (nextAt == null) {
      return { nextAt: null, nextRate: null, faltan: 0, extraGain: 0 };
    }
    const objetivo = calcPago(nextAt, enRacha, 2, periodo);
    return {
      nextAt,
      nextRate: getTarifaTier2(nextAt, periodo),
      faltan: nextAt - horas,
      extraGain: Math.max(0, objetivo.pagoTotal - pagoHoy.pagoTotal),
    };
  }

  if (tier === 0) {
    return { nextAt: null, nextRate: null, faltan: 0, extraGain: 0 };
  }

  const hoy = calcPago(horasMes, enRacha, 1, periodo);
  if (hoy.horas < META_MENSUAL_HORAS) {
    const faltan = META_MENSUAL_HORAS - hoy.horas;
    const objetivo = calcPago(META_MENSUAL_HORAS + 1, enRacha, 1, periodo);
    return {
      nextAt: META_MENSUAL_HORAS,
      nextRate: TARIFA_RACHA,
      faltan,
      extraGain: Math.max(0, objetivo.pagoTotal - hoy.pagoTotal),
    };
  }
  return {
    nextAt: null,
    nextRate: getTarifaExcedente(periodo),
    faltan: 0,
    extraGain: 0,
  };
}

export const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);

/**
 * Nombre corto para mostrar: primer nombre completo + inicial del segundo nombre.
 * Ej: "Gerson Rodríguez"                    -> "Gerson R"
 *     "Leandra victoria Hernández"          -> "Leandra v"
 *     "Keisy Alexandra Palacios Guilarte"   -> "Keisy A"
 *
 * Primero pasa por `nombreVisible`: el nombre registral no se muestra nunca, y
 * el corto sale del nombre que la persona quiere ver ("Elionira Juárez" -> "Elionira J").
 */
export function nombreCorto(nombre: string): string {
  const parts = nombreVisible(nombre).split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts[0]} ${parts[1].charAt(0)}`;
}

export function getSupervisorStats(members: EquipoMember[]): SupervisorStat[] {
  const parseHours = (val: string | null) => parseFloat(val || "0") || 0;
  const groups: { [key: string]: EquipoMember[] } = {};
  members.forEach((m) => {
    const supName = (m.supervisor || "Sin Supervisor").trim();
    if (!groups[supName]) groups[supName] = [];
    groups[supName].push(m);
  });

  const stats: SupervisorStat[] = Object.keys(groups).map((name) => {
    const teamMembers = groups[name];
    let totalApproved = 0;
    let totalApprovedRaw = 0;
    let totalNoApproved = 0;
    teamMembers.forEach((m) => {
      totalApproved += getHorasMes(m);
      totalApprovedRaw += parseHours(m.horas_aprobadas);
      totalNoApproved += parseHours(m.no_aprobadas);
    });
    const avgApproved = teamMembers.length > 0 ? totalApproved / teamMembers.length : 0;
    const total = totalApprovedRaw + totalNoApproved;
    const ratio = total > 0 ? (totalApprovedRaw / total) * 100 : 100;
    const sortedTeam = [...teamMembers].sort((a, b) => getHorasMes(b) - getHorasMes(a));
    return {
      nombre: name,
      total_aprobadas: totalApproved,
      total_no_aprobadas: totalNoApproved,
      avg_aprobadas: avgApproved,
      total_miembros: teamMembers.length,
      ratio_aprobacion: Math.round(ratio),
      miembros: sortedTeam
    };
  });
  return stats.sort((a, b) => b.total_aprobadas - a.total_aprobadas);
}

