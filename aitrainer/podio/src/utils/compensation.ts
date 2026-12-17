import {
  CompensationInfo,
  CompensationLevel,
  EquipoMember,
  MemberTier,
  RachaInfo,
  RangoTier,
} from "../types";
import { getHorasMes } from "./horas";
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
  UMBRAL_T2_PRO,
} from "./tarifas";

type MiembroSalario = Pick<
  EquipoMember,
  | "horas_aprobadas"
  | "prev_month"
  | "racha"
  | "tier"
  | "tierBase"
  | "tierRango"
  | "tier2_horas_aprobadas"
  | "horasTier2Api"
  | "horasTtai"
  | "horasFieldmotion"
>;

/**
 * Colores del nivel alcanzado por horas del MES CORRIENTE.
 *
 * Tier 0: tarifa plana base.
 *
 * Tier 1:
 *   100h+    → Meta alcanzada (dorado, robot iluminado)
 *   en racha → Racha activa (esmeralda; la racha NO cambia la tarifa)
 *   resto    → En camino (gris, $2.00/h)
 *
 * Tier 2:
 *   101h+    → Nivel 4 (dorado)
 *   81-100h  → Nivel 3 (violeta)
 *   51-80h   → Nivel 2 (esmeralda)
 *   1-50h    → Nivel 1 (azul)
 *   0h       → Sin horas (gris)
 */
export function getVisualLevelColor(
  horas: number,
  enRacha = false,
  tier: MemberTier = 1,
  periodo?: string | null,
  rango: RangoTier = "base"
): {
  tier: string;
  ringColor: string;
  gradient: string;
  bgLight: string;
  textAccent: string;
  badgeClass: string;
  iconColor: string;
} {
  // Tier 2 Pro / Elite: mismo nivel visual por horas, pero el badge y los
  // colores identifican el rango alcanzado al cerrar el mes anterior.
  if (tier === 2 && rango !== "base") {
    const base = getVisualLevelColor(horas, enRacha, 2, periodo);
    const elite = rango === "elite";
    return {
      ...base,
      tier: elite ? "Tier 2 Elite" : "Tier 2 Pro",
      ringColor: elite ? "#F59E0B" : "#D946EF",
      bgLight: elite ? "bg-amber-50" : "bg-fuchsia-50",
      textAccent: elite ? "text-amber-700" : "text-fuchsia-600",
      badgeClass: elite
        ? "bg-gradient-to-r from-amber-400 to-yellow-500 text-white shadow-sm shadow-amber-200"
        : "bg-gradient-to-r from-fuchsia-500 to-pink-500 text-white shadow-sm shadow-fuchsia-200",
      iconColor: elite ? "text-amber-500" : "text-fuchsia-500",
    };
  }
  if (tier === 2) {
    const nivel = getT2Nivel(horas, periodo);
    if (nivel >= 4) {
      return {
        tier: "Tier 2 · Nivel 4",
        ringColor: "#F59E0B",
        gradient: "from-amber-400 via-orange-400 to-amber-500",
        bgLight: "bg-amber-50",
        textAccent: "text-amber-600",
        badgeClass:
          "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-300/40",
        iconColor: "text-amber-500",
      };
    }
    if (nivel === 3) {
      return {
        tier: "Tier 2 · Nivel 3",
        ringColor: "#8B5CF6",
        gradient: "from-violet-400 to-purple-500",
        bgLight: "bg-violet-50",
        textAccent: "text-violet-600",
        badgeClass:
          "bg-gradient-to-r from-violet-500 to-purple-500 text-white shadow-sm shadow-violet-200",
        iconColor: "text-violet-500",
      };
    }
    if (nivel === 2) {
      return {
        tier: "Tier 2 · Nivel 2",
        ringColor: "#10B981",
        gradient: "from-emerald-400 to-teal-500",
        bgLight: "bg-emerald-50",
        textAccent: "text-emerald-600",
        badgeClass: "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-200",
        iconColor: "text-emerald-500",
      };
    }
    if (nivel === 1) {
      return {
        tier: "Tier 2 · Nivel 1",
        ringColor: "#0284C7",
        gradient: "from-sky-400 to-blue-500",
        bgLight: "bg-sky-50",
        textAccent: "text-sky-600",
        badgeClass: "bg-gradient-to-r from-sky-500 to-blue-500 text-white shadow-sm shadow-sky-200",
        iconColor: "text-sky-500",
      };
    }
    return {
      tier: "Tier 2 · Sin horas",
      ringColor: "#CBD5E1",
      gradient: "from-slate-300 to-slate-400",
      bgLight: "bg-slate-100",
      textAccent: "text-slate-500",
      badgeClass: "bg-slate-200 text-slate-600",
      iconColor: "text-slate-400",
    };
  }

  if (tier === 0) {
    return {
      tier: "Tier 0 · Base",
      ringColor: "#0284C7",
      gradient: "from-sky-400 to-blue-500",
      bgLight: "bg-sky-50",
      textAccent: "text-sky-600",
      badgeClass: "bg-gradient-to-r from-sky-500 to-blue-500 text-white shadow-sm shadow-sky-200",
      iconColor: "text-sky-500",
    };
  }

  if (horas >= META_MENSUAL_HORAS) {
    return {
      tier: "Meta 100h",
      ringColor: "#F59E0B",
      gradient: "from-amber-400 via-orange-400 to-amber-500",
      bgLight: "bg-amber-50",
      textAccent: "text-amber-600",
      badgeClass:
        "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-300/40",
      iconColor: "text-amber-500",
    };
  }
  if (enRacha) {
    return {
      tier: "En Racha",
      ringColor: "#10B981",
      gradient: "from-emerald-400 to-teal-500",
      bgLight: "bg-emerald-50",
      textAccent: "text-emerald-600",
      badgeClass: "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-sm shadow-emerald-200",
      iconColor: "text-emerald-500",
    };
  }
  return {
    tier: "En Camino",
    ringColor: "#CBD5E1",
    gradient: "from-slate-300 to-slate-400",
    bgLight: "bg-slate-100",
    textAccent: "text-slate-500",
    badgeClass: "bg-slate-200 text-slate-600",
    iconColor: "text-slate-400",
  };
}

/** Copia motivacional según meta mensual, racha y tier. */
export function getMotivationalCopy(
  horasAprobadas: number,
  racha: RachaInfo | null | undefined = null,
  tier: MemberTier = 1,
  periodo?: string | null,
  rango: RangoTier = "base"
): string {
  if (tier === 2) {
    const meta = getMetaT2Horas(periodo);
    const cortes = getT2Cortes(periodo);
    const tarifaMax = getTarifaTier2(meta, periodo);
    // Rangos Pro / Elite: la meta sigue siendo 101h para conservar el tier;
    // 115h es el escalón de ascenso a Elite (ver utils/tierEstado.ts).
    if (rango === "elite") {
      if (horasAprobadas >= meta) {
        return `¡Tier 2 Elite! Cierra el mes con ${meta}h o más para conservar el rango 👑 ($${tarifaMax}/h).`;
      }
      return `Tier 2 Elite: te faltan ${(meta - horasAprobadas).toFixed(1)}h para conservar el rango (meta ${meta}h). Llevas ${horasAprobadas.toFixed(1)}h del mes.`;
    }
    if (rango === "pro") {
      if (horasAprobadas >= UMBRAL_T2_PRO) {
        return `¡Tier 2 Pro con ${UMBRAL_T2_PRO}h! Si cierras el mes así, asciendes a Tier 2 Elite 👑 ($${tarifaMax}/h).`;
      }
      if (horasAprobadas >= meta) {
        return `Tier 2 Pro: conservas el rango con ${meta}h; con ${UMBRAL_T2_PRO}h cierras el mes y asciendes a Tier 2 Elite 👑. Llevas ${horasAprobadas.toFixed(1)}h.`;
      }
      return `Tier 2 Pro: te faltan ${(meta - horasAprobadas).toFixed(1)}h para conservar el rango (meta ${meta}h). Llevas ${horasAprobadas.toFixed(1)}h del mes.`;
    }
    if (horasAprobadas >= meta) {
      return `¡Nivel máximo Tier 2 alcanzado! Cada hora del mes se paga a $${tarifaMax}/h 👑 Con ${UMBRAL_T2_PRO}h cierras el mes como Tier 2 Pro.`;
    }
    const nextAt = cortes.find((c) => c > horasAprobadas) ?? meta;
    const nextRate = getTarifaTier2(nextAt, periodo);
    return `Te faltan ${(nextAt - horasAprobadas).toFixed(1)}h para subir a $${nextRate.toFixed(
      2
    )}/h. Llevas ${horasAprobadas.toFixed(1)}h del mes.`;
  }

  if (tier === 0) {
    return `Tarifa plana Tier 0: cada hora del mes se paga a $${TARIFA_BASE.toFixed(2)}/h.`;
  }

  const enRacha = racha?.enRacha ?? false;
  const excedente = getTarifaExcedente(periodo);
  if (horasAprobadas >= META_MENSUAL_HORAS) {
    return `¡Meta de 100h alcanzada! Robot iluminado: $${TARIFA_RACHA.toFixed(
      2
    )}/h y cada hora extra a $${excedente.toFixed(2)}/h 👑`;
  }
  if (enRacha) {
    const faltan = (META_MENSUAL_HORAS - horasAprobadas).toFixed(1);
    return `¡Racha activa! Semana en verde 🔥 Faltan ${faltan}h para llegar a las 100h del mes, que es lo que sube la tarifa a $${TARIFA_RACHA.toFixed(2)}/h.`;
  }
  const faltanRacha = racha ? racha.faltanSemana : 0;
  const faltanMes = (META_MENSUAL_HORAS - horasAprobadas).toFixed(1);
  if (faltanRacha > 0) {
    return `Te faltan ${faltanRacha.toFixed(1)}h esta semana para cerrar en verde 🔥 La racha no cambia la tarifa ($${TARIFA_BASE.toFixed(2)}/h): el $${TARIFA_RACHA.toFixed(2)}/h llega con las 100h del mes.`;
  }
  return `Asegura 25h esta semana: faltan ${faltanMes}h para encender la meta de 100h y cobrar $${TARIFA_RACHA.toFixed(2)}/h ⚡`;
}

function paletaTier2(nivel: number, gradient: string) {
  if (nivel >= 4) {
    return {
      bg: "bg-amber-50",
      border: "border-amber-200",
      text: "text-amber-600",
      badgeBg: "bg-gradient-to-r from-amber-400 to-orange-500",
      glow: "",
      gradient,
    };
  }
  if (nivel === 3) {
    return {
      bg: "bg-violet-50",
      border: "border-violet-200",
      text: "text-violet-600",
      badgeBg: "bg-violet-500",
      glow: "",
      gradient,
    };
  }
  if (nivel === 2) {
    return {
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      text: "text-emerald-600",
      badgeBg: "bg-emerald-500",
      glow: "",
      gradient,
    };
  }
  return {
    bg: "bg-sky-50",
    border: "border-sky-200",
    text: "text-sky-600",
    badgeBg: "bg-sky-500",
    glow: "",
    gradient,
  };
}

function compensacionTier2(
  horas: number,
  enRacha: boolean,
  periodo?: string | null,
  rango: RangoTier = "base"
): CompensationInfo {
  const pago = calcPago(horas, enRacha, 2, periodo);
  const visual = getVisualLevelColor(horas, enRacha, 2, periodo, rango);
  const tarifa = getTarifaTier2(horas, periodo);
  const meta = getMetaT2Horas(periodo);
  const cortes = getT2Cortes(periodo);
  const nombreRango =
    rango === "elite" ? "Tier 2 Elite" : rango === "pro" ? "Tier 2 Pro" : null;

  if (horas <= 0) {
    return {
      level: 0,
      label: nombreRango ?? "Tier 2 · Sin horas",
      subLabel: "$0/h · el mes no registra horas aprobadas",
      rate: 0,
      payment: 0,
      horas: 0,
      nextLevelAt: cortes[0] ?? 51,
      progressPercent: 0,
      hoursToNext: cortes[0] ?? 51,
      emoji: "🌱",
      color: {
        bg: "bg-slate-50",
        border: "border-slate-200",
        text: "text-slate-500",
        badgeBg: "bg-slate-400",
        glow: "",
        gradient: visual.gradient,
      },
    };
  }

  if (horas >= meta) {
    return {
      level: 4,
      label: nombreRango ?? "Tier 2 · Nivel 4",
      subLabel:
        rango === "elite"
          ? `$${tarifa.toFixed(2)}/h · tarifa máxima · conserva con ${meta}h`
          : rango === "pro"
          ? `$${tarifa.toFixed(2)}/h · tarifa máxima · ${UMBRAL_T2_PRO}h → Elite`
          : `$${tarifa.toFixed(2)}/h · tarifa máxima`,
      rate: tarifa,
      payment: pago.pagoTotal,
      horas,
      nextLevelAt: null,
      progressPercent: 100,
      hoursToNext: 0,
      emoji: rango === "elite" ? "👑" : rango === "pro" ? "🏆" : "👑",
      color: paletaTier2(4, visual.gradient),
    };
  }

  const nivel = getT2Nivel(horas, periodo) as CompensationLevel;
  const nextAt = cortes.find((c) => c > horas) ?? meta;
  const prevAt = nivel >= 2 ? cortes[nivel - 2] : 0;
  const nextRate = getTarifaTier2(nextAt, periodo);
  const emoji = nivel === 3 ? "💎" : nivel === 2 ? "🔥" : "⚡";

  return {
    level: nivel,
    label: nombreRango ?? `Tier 2 · Nivel ${nivel}`,
    subLabel: `$${tarifa.toFixed(2)}/h · sube a $${nextRate.toFixed(2)}/h con ${nextAt}h`,
    rate: tarifa,
    payment: pago.pagoTotal,
    horas,
    nextLevelAt: nextAt,
    progressPercent: Math.min(100, ((horas - prevAt) / (nextAt - prevAt)) * 100),
    hoursToNext: Math.max(0, nextAt - horas),
    emoji,
    color: paletaTier2(nivel, visual.gradient),
  };
}

function compensacionTier0(horas: number): CompensationInfo {
  const visual = getVisualLevelColor(horas, false, 0);
  return {
    level: 1,
    label: "Tier 0 · Base",
    subLabel: `$${TARIFA_BASE.toFixed(2)}/h · tarifa plana`,
    rate: TARIFA_BASE,
    payment: horas * TARIFA_BASE,
    horas,
    nextLevelAt: null,
    progressPercent: 100,
    hoursToNext: 0,
    emoji: "🤖",
    color: {
      bg: "bg-sky-50",
      border: "border-sky-200",
      text: "text-sky-600",
      badgeBg: "bg-sky-500",
      glow: "",
      gradient: visual.gradient,
    },
  };
}

/**
 * Detalle de compensación del mes de un miembro.
 *
 * Tier 0: tarifa plana base.
 * Tier 1: tarifa base (100h), tramo extra por encima de 100h y progreso.
 * Tier 2: tarifa única del tramo alcanzado y progreso al siguiente umbral.
 */
export function getCompensationInfo(
  member: MiembroSalario | null | undefined,
  periodo?: string | null
): CompensationInfo {
  const horas = getHorasMes(member ?? { horas_aprobadas: null, prev_month: null });
  const enRacha = member?.racha?.enRacha ?? false;
  const tier: MemberTier = member?.tier ?? 1;
  const rango: RangoTier =
    member?.tierRango === "pro" || member?.tierRango === "elite"
      ? member.tierRango
      : "base";

  if (tier === 2) return compensacionTier2(horas, enRacha, periodo, rango);
  if (tier === 0) return compensacionTier0(horas);

  const pago = calcPago(horas, enRacha, 1, periodo);
  const visual = getVisualLevelColor(horas, enRacha, 1, periodo);
  const excedente = getTarifaExcedente(periodo);

  const metaAlcanzada = pago.metaAlcanzada;
  const nivel = metaAlcanzada ? 3 : enRacha ? 2 : 1;

  if (nivel === 3) {
    return {
      level: 3,
      label: "Meta alcanzada",
      subLabel: `$${TARIFA_RACHA.toFixed(2)}/h desde 100h + $${excedente.toFixed(2)}/h extra`,
      rate: pago.tarifaEfectiva,
      payment: pago.pagoTotal,
      horas,
      nextLevelAt: null,
      progressPercent: 100,
      hoursToNext: 0,
      emoji: "👑",
      color: {
        bg: "bg-amber-50",
        border: "border-amber-200",
        text: "text-amber-600",
        badgeBg: "bg-gradient-to-r from-amber-400 to-orange-500",
        glow: "",
        gradient: visual.gradient,
      },
    };
  }

  if (nivel === 2) {
    return {
      level: 2,
      label: "En racha",
      subLabel: `$${TARIFA_BASE.toFixed(2)}/h · sube al llegar a 100h`,
      rate: TARIFA_BASE,
      payment: pago.pagoTotal,
      horas,
      nextLevelAt: META_MENSUAL_HORAS,
      progressPercent: Math.min(100, (horas / META_MENSUAL_HORAS) * 100),
      hoursToNext: Math.max(0, META_MENSUAL_HORAS - horas),
      emoji: "🔥",
      color: {
        bg: "bg-emerald-50",
        border: "border-emerald-200",
        text: "text-emerald-600",
        badgeBg: "bg-emerald-500",
        glow: "",
        gradient: visual.gradient,
      },
    };
  }

  return {
    level: 1,
    label: "Base",
    subLabel: `$${TARIFA_BASE.toFixed(2)}/h`,
    rate: TARIFA_BASE,
    payment: pago.pagoTotal,
    horas,
    nextLevelAt: META_MENSUAL_HORAS,
    progressPercent: Math.min(100, (horas / META_MENSUAL_HORAS) * 100),
    hoursToNext: Math.max(0, META_MENSUAL_HORAS - horas),
    emoji: "🌱",
    color: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-600",
      badgeBg: "bg-blue-500",
      glow: "",
      gradient: visual.gradient,
    },
  };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
