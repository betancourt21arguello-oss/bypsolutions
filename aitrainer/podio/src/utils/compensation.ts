import { CompensationInfo, EquipoMember, MemberTier, RachaInfo } from "../types";
import { getHorasMes } from "./horas";
import {
  calcPago,
  getTarifaTier2,
  META_MENSUAL_HORAS,
  META_T2_HORAS,
  TARIFA_BASE,
  TARIFA_EXCEDENTE,
  TARIFA_RACHA,
} from "./tarifas";

type MiembroSalario = Pick<
  EquipoMember,
  "horas_aprobadas" | "prev_month" | "racha" | "tier" | "tier2_horas_aprobadas"
>;

/**
 * Colores del nivel alcanzado por horas del MES CORRIENTE.
 *
 * Tier 1:
 *   100h+    → Meta alcanzada (dorado, robot iluminado)
 *   en racha → Racha activa (esmeralda; la racha NO cambia la tarifa)
 *   resto    → En camino (gris, $2.50/h)
 *
 * Tier 2:
 *   81h+     → Nivel 3 (dorado)
 *   51-80h   → Nivel 2 (esmeralda)
 *   1-50h    → Nivel 1 (azul)
 *   0h       → Sin horas (gris)
 */
export function getVisualLevelColor(
  horas: number,
  enRacha = false,
  tier: MemberTier = 1
) {
  if (tier === 2) {
    if (horas >= META_T2_HORAS) {
      return {
        tier: "Tier 2 · Nivel 3",
        ringColor: "#F59E0B",
        gradient: "from-amber-400 via-orange-400 to-amber-500",
        bgLight: "bg-amber-50",
        textAccent: "text-amber-600",
        badgeClass:
          "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-300/40",
        iconColor: "text-amber-500",
      };
    }
    if (horas >= 51) {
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
    if (horas > 0) {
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
  tier: MemberTier = 1
): string {
  if (tier === 2) {
    if (horasAprobadas >= META_T2_HORAS) {
      return "¡Nivel máximo Tier 2 alcanzado! Cada hora del mes se paga a $3.50/h 👑";
    }
    if (horasAprobadas >= 51) {
      return `Te faltan ${(META_T2_HORAS - horasAprobadas).toFixed(1)}h para el nivel máximo ($3.50/h). Ahora cobras $3.00/h.`;
    }
    return `Con 51h del mes subes a $3.00/h y con 81h a $3.50/h. Llevas ${horasAprobadas.toFixed(1)}h.`;
  }

  const enRacha = racha?.enRacha ?? false;
  if (horasAprobadas >= META_MENSUAL_HORAS) {
    return "¡Meta de 100h alcanzada! Robot iluminado: $2.50/h y cada hora extra a $3.3344/h 👑";
  }
  if (enRacha) {
    const faltan = (META_MENSUAL_HORAS - horasAprobadas).toFixed(1);
    return `¡Racha activa! Semana en verde 🔥 Faltan ${faltan}h para llegar a las 100h del mes, que es lo que sube la tarifa a $2.50/h.`;
  }
  const faltanRacha = racha ? racha.faltanSemana : 0;
  const faltanMes = (META_MENSUAL_HORAS - horasAprobadas).toFixed(1);
  if (faltanRacha > 0) {
    return `Te faltan ${faltanRacha.toFixed(1)}h esta semana para cerrar en verde 🔥 La racha no cambia la tarifa ($2.50/h): el $2.50/h llega con las 100h del mes.`;
  }
  return `Asegura 25h esta semana: faltan ${faltanMes}h para encender la meta de 100h y cobrar $2.50/h ⚡`;
}

function compensacionTier2(
  horas: number,
  enRacha: boolean
): CompensationInfo {
  const pago = calcPago(horas, enRacha, 2);
  const visual = getVisualLevelColor(horas, enRacha, 2);
  const tarifa = getTarifaTier2(horas);

  if (horas >= META_T2_HORAS) {
    return {
      level: 3,
      label: "Tier 2 · Nivel 3",
      subLabel: `$${tarifa.toFixed(2)}/h · tarifa máxima`,
      rate: tarifa,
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

  if (horas >= 51) {
    return {
      level: 2,
      label: "Tier 2 · Nivel 2",
      subLabel: `$${tarifa.toFixed(2)}/h · sube a $3.50/h con 81h`,
      rate: tarifa,
      payment: pago.pagoTotal,
      horas,
      nextLevelAt: META_T2_HORAS,
      progressPercent: Math.min(100, ((horas - 51) / (META_T2_HORAS - 51)) * 100),
      hoursToNext: Math.max(0, META_T2_HORAS - horas),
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

  if (horas > 0) {
    return {
      level: 1,
      label: "Tier 2 · Nivel 1",
      subLabel: `$${tarifa.toFixed(2)}/h · sube a $3.00/h con 51h`,
      rate: tarifa,
      payment: pago.pagoTotal,
      horas,
      nextLevelAt: 51,
      progressPercent: Math.min(100, (horas / 51) * 100),
      hoursToNext: Math.max(0, 51 - horas),
      emoji: "⚡",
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

  return {
    level: 0,
    label: "Tier 2 · Sin horas",
    subLabel: "$0/h · el mes no registra horas aprobadas",
    rate: 0,
    payment: 0,
    horas: 0,
    nextLevelAt: 51,
    progressPercent: 0,
    hoursToNext: 51,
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

/**
 * Detalle de compensación del mes de un miembro.
 *
 * Tier 1: tarifa base (100h), tramo extra por encima de 100h y progreso.
 * Tier 2: tarifa plana del tramo alcanzado y progreso al siguiente umbral.
 */
export function getCompensationInfo(member: MiembroSalario | null | undefined): CompensationInfo {
  const horas = getHorasMes(member ?? { horas_aprobadas: null, prev_month: null });
  const enRacha = member?.racha?.enRacha ?? false;
  const tier: MemberTier = member?.tier ?? 1;

  if (tier === 2) return compensacionTier2(horas, enRacha);

  const pago = calcPago(horas, enRacha, 1);
  const visual = getVisualLevelColor(horas, enRacha, 1);

  const metaAlcanzada = pago.metaAlcanzada;
  const nivel = metaAlcanzada ? 3 : enRacha ? 2 : 1;

  if (nivel === 3) {
    return {
      level: 3,
      label: "Meta alcanzada",
      // El "$2.50/h desde 100h" va dicho porque este subLabel se lee suelto: sin
      // el 100h al lado parece la tarifa de la racha, y la racha no la da.
      subLabel: `$${TARIFA_RACHA.toFixed(2)}/h desde 100h + $${TARIFA_EXCEDENTE.toFixed(4)}/h extra`,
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
      // La racha no cambia la tarifa: el nivel distingue a quién va bien, pero
      // el dinero depende solo de las horas del mes (ver utils/tarifas.ts).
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
