import { CompensationInfo } from "../types";
import { getNetHours } from "./neon";

export function getVisualLevelColor(
  horasAprobadas: number,
  prevMonth: string | null | undefined = null
) {
  // Se descuentan las horas del mes anterior (prev_month) para que la tarifa
  // y el pago reflejen únicamente la producción del mes corriente.
  const horas = getNetHours(Math.max(0, horasAprobadas), prevMonth);
  if (horas >= 160) {
    return {
      tier: "Élite",
      ringColor: "#F59E0B",
      gradient: "from-amber-400 via-orange-400 to-amber-500",
      bgLight: "bg-amber-50",
      textAccent: "text-amber-600",
      badgeClass: "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-300/40",
      iconColor: "text-amber-500",
    };
  }
  if (horas >= 140) {
    return {
      tier: "Rendimiento+",
      ringColor: "#8B5CF6",
      gradient: "from-violet-500 to-indigo-500",
      bgLight: "bg-violet-50",
      textAccent: "text-violet-600",
      badgeClass: "bg-violet-500 text-white shadow-sm shadow-violet-200",
      iconColor: "text-violet-500",
    };
  }
  if (horas >= 100) {
    return {
      tier: "Nivel 1",
      ringColor: "#3B82F6",
      gradient: "from-blue-500 to-sky-500",
      bgLight: "bg-blue-50",
      textAccent: "text-blue-600",
      badgeClass: "bg-blue-500 text-white shadow-sm shadow-blue-200",
      iconColor: "text-blue-500",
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

export function getMotivationalCopy(
  horasAprobadas: number,
  prevMonth: string | null | undefined = null
): string {
  const horas = getNetHours(Math.max(0, horasAprobadas), prevMonth);
  if (horas >= 160) {
    return "¡Meta Élite 160h conquistada! Tarifa máxima activa ($2.80/h) 👑";
  }
  if (horas >= 140) {
    const remaining = (160 - horas).toFixed(1);
    return `¡Estás a solo ${remaining}h de desbloquear el Nivel Élite ($2.80/h)! 🔥`;
  }
  if (horas > 100) {
    const remaining = (160 - horas).toFixed(1);
    return `¡Tarifa $2.50/h activa! Faltan ${remaining}h para la meta Élite de 160h ⚡`;
  }
  const remaining = (101 - horas).toFixed(1);
  return `¡Ganas $${(horas * 2).toFixed(2)} hoy! Faltan ${remaining}h para subir a $2.50/h 🚀`;
}

export function getCompensationInfo(
  horasAprobadas: number,
  prevMonth: string | null | undefined = null
): CompensationInfo {
  // Horas del mes corriente = horas_aprobadas − prev_month (mes anterior).
  // Si prevMonth es NULL no se descuenta nada (comportamiento original).
  const horas = getNetHours(Math.max(0, horasAprobadas), prevMonth);
  const visual = getVisualLevelColor(horas);

  // TARIFA BASE: todos cobran $2.00/h mientras tengan 100h o menos producidas
  if (horas <= 100) {
    return {
      level: 1,
      label: "Base",
      subLabel: "$2.00/h",
      rate: 2.0,
      payment: horas * 2.0,
      horas,
      nextLevelAt: 101,
      progressPercent: Math.min(100, (horas / 100) * 100),
      hoursToNext: Math.max(0, 101 - horas),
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

  // TARIFA MEDIA: más de 100h y menos de 160h → $2.50/h
  if (horas < 160) {
    return {
      level: 2,
      label: horas >= 140 ? "Nivel 2+" : "Nivel 2",
      subLabel: "$2.50/h",
      rate: 2.5,
      payment: horas * 2.5,
      horas,
      nextLevelAt: 160,
      progressPercent: Math.min(100, ((horas - 100) / (160 - 100)) * 100),
      hoursToNext: 160 - horas,
      emoji: horas >= 140 ? "🔥" : "🚀",
      color: {
        bg: horas >= 140 ? "bg-violet-50" : "bg-blue-50",
        border: horas >= 140 ? "border-violet-200" : "border-blue-200",
        text: horas >= 140 ? "text-violet-600" : "text-blue-600",
        badgeBg: horas >= 140 ? "bg-violet-500" : "bg-blue-500",
        glow: "",
        gradient: visual.gradient,
      },
    };
  }

  return {
    level: 3,
    label: "Élite",
    subLabel: "$2.80/h",
    rate: 2.8,
    payment: horas * 2.8,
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

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
