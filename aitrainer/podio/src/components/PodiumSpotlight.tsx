import { motion } from "framer-motion";
import { EquipoMember, ReferralStat } from "../types";
import { getNeonLevel, getPago, getReferralBonus, getHorasMes, fmt, nombreCorto } from "../utils/neon";
import { inicialesNombre } from "../utils/nombre";
import TierBadge from "./TierBadge";

interface PodiumSpotlightProps {
  members: EquipoMember[];
  referralStats: ReferralStat[];
  onSelectAgent?: (name: string) => void;
}

export default function PodiumSpotlight({
  members,
  referralStats,
  onSelectAgent,
}: PodiumSpotlightProps) {
  // Calcular ranking por INGRESO TOTAL (pago horas + bono referidos)
  const rankedByTotalIncome = [...members]
    .map((m) => {
      // `horas` = horas del MES CORRIENTE (acumulado − prev_month): es lo que se
      // muestra en la tarjeta y lo que define el nivel/tarifa del badge.
      const horas = getHorasMes(m);
      // El pago depende solo de las horas del mes y de su meta de 100h.
      const pagoHoras = getPago(m).pagoTotal;
      const refInfo = getReferralBonus(m.nombre, referralStats);
      const ingresoTotal = pagoHoras + refInfo.bonus;
      return {
        member: m,
        horas,
        pagoHoras,
        refBonus: refInfo.bonus,
        refCount: refInfo.count,
        ingresoTotal,
      };
    })
    .sort((a, b) => b.ingresoTotal - a.ingresoTotal);

  const first = rankedByTotalIncome[0] || null;
  const second = rankedByTotalIncome[1] || null;
  const third = rankedByTotalIncome[2] || null;

  const renderCard = (
    item: (typeof rankedByTotalIncome)[number] | null,
    place: 1 | 2 | 3,
    heightClass: string
  ) => {
    if (!item) return null;
    const { member, horas, pagoHoras, refBonus, refCount, ingresoTotal } = item;
    const lvl = getNeonLevel(horas, member.racha?.enRacha, member.tier);
    const shortName = nombreCorto(member.nombre);

    const placeStyles = {
      1: {
        badge: "🥇 #1",
        border: "border-amber-300",
        bg: "bg-gradient-to-b from-amber-50/90 via-white to-white",
        avatarBg: "bg-gradient-to-br from-amber-400 to-orange-500 text-white",
        glow: "shadow-[0_12px_32px_-8px_rgba(245,158,11,0.25)]",
        ring: "ring-4 ring-amber-200",
        pill: "bg-amber-100 text-amber-800 border-amber-200",
      },
      2: {
        badge: "🥈 #2",
        border: "border-blue-200",
        bg: "bg-gradient-to-b from-blue-50/80 via-white to-white",
        avatarBg: "bg-gradient-to-br from-blue-500 to-sky-500 text-white",
        glow: "shadow-[0_8px_24px_-10px_rgba(2,132,199,0.18)]",
        ring: "ring-2 ring-blue-200",
        pill: "bg-blue-100 text-blue-800 border-blue-200",
      },
      3: {
        badge: "🥉 #3",
        border: "border-orange-200",
        bg: "bg-gradient-to-b from-orange-50/80 via-white to-white",
        avatarBg: "bg-gradient-to-br from-orange-400 to-amber-600 text-white",
        glow: "shadow-[0_8px_24px_-10px_rgba(249,115,22,0.16)]",
        ring: "ring-2 ring-orange-200",
        pill: "bg-orange-100 text-orange-800 border-orange-200",
      },
    }[place];

    return (
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: place === 1 ? 0.1 : place === 2 ? 0 : 0.2 }}
        onClick={() => onSelectAgent && onSelectAgent(member.nombre)}
        className={`group relative flex flex-col justify-between rounded-3xl border-2 ${placeStyles.border} ${placeStyles.bg} ${placeStyles.glow} p-4 transition-all duration-300 hover:-translate-y-1 cursor-pointer ${heightClass}`}
      >
        {place === 1 && (
          <motion.span
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity }}
            className="absolute -top-4 left-1/2 -translate-x-1/2 text-2xl drop-shadow"
          >
            👑
          </motion.span>
        )}

        {/* Top: Badge de posición */}
        <div className="flex items-center">
          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${placeStyles.pill}`}>
            {placeStyles.badge}
          </span>
        </div>

        {/* Centro: Avatar + Nombre */}
        <div className="flex flex-col items-center text-center my-auto">
          <div
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${placeStyles.avatarBg} ${placeStyles.ring} flex items-center justify-center font-black text-sm sm:text-base shadow-sm mb-1.5`}
          >
            {inicialesNombre(member.nombre)}
          </div>
          <span className="text-xs sm:text-sm font-black text-slate-800 line-clamp-1">
            {shortName}
          </span>
          <div className="flex min-w-0 items-center justify-center gap-1">
            <TierBadge tier={member.tier} rango={member.tierRango} headmountPropio={member.headmount_propio} />
            <span className="truncate text-[10px] text-slate-400">
              {member.supervisor || "Comunidad ByP"}
            </span>
          </div>
        </div>

        {/* INGRESO TOTAL DESTACADO (Horas + Referidos) */}
        <div className="pt-2 border-t border-slate-100 text-center space-y-1">
          <div className="text-base sm:text-lg font-black font-mono text-slate-900 leading-none">
            {fmt(ingresoTotal)}
          </div>
          <div className="flex items-center justify-center gap-1.5 text-[9.5px] font-mono font-bold text-slate-500">
            <span className="bg-slate-100 px-1.5 py-0.5 rounded-full text-slate-700">
              {horas.toFixed(0)}h ({fmt(pagoHoras)})
            </span>
            {refBonus > 0 && (
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                +{refCount} ref ({fmt(refBonus)})
              </span>
            )}
          </div>
          <span className={`inline-block text-[8.5px] font-bold px-2 py-0.5 rounded-full ${lvl.badge}`}>
            {lvl.name}
          </span>
        </div>
      </motion.div>
    );
  };

  return (
    <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5 items-end">
      {/* 1ro en el centro elevado */}
      <div className="order-2">{renderCard(first, 1, "h-[250px] sm:h-[275px]")}</div>
      {/* 2do a la izquierda */}
      <div className="order-1">{renderCard(second, 2, "h-[220px] sm:h-[240px]")}</div>
      {/* 3ro a la derecha */}
      <div className="order-3">{renderCard(third, 3, "h-[210px] sm:h-[228px]")}</div>
    </div>
  );
}
