import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { EquipoMember, ReferralStat } from "../types";
import { getNeonLevel, getPago, getReferralBonus, fmt } from "../utils/neon";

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
  const parseHours = (val: string | null) => parseFloat(val || "0") || 0;

  // Calcular ranking por INGRESO TOTAL (pago horas + bono referidos)
  const rankedByTotalIncome = [...members]
    .map((m) => {
      const horas = parseHours(m.horas_aprobadas);
      const pagoHoras = getPago(horas);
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

  const triggerCelebrate = (e: React.MouseEvent) => {
    e.stopPropagation();
    confetti({
      particleCount: 65,
      spread: 70,
      origin: { y: 0.6 },
      colors: ["#F59E0B", "#0284C7", "#8B5CF6", "#10B981"],
    });
  };

  const renderCard = (
    item: (typeof rankedByTotalIncome)[number] | null,
    place: 1 | 2 | 3,
    heightClass: string
  ) => {
    if (!item) return null;
    const { member, horas, pagoHoras, refBonus, refCount, ingresoTotal } = item;
    const lvl = getNeonLevel(horas);
    const shortName = member.nombre.split(" ").slice(0, 2).join(" ");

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

        {/* Top: Badge + bandera */}
        <div className="flex items-center justify-between">
          <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${placeStyles.pill}`}>
            {placeStyles.badge}
          </span>
          <button
            onClick={triggerCelebrate}
            className="text-base hover:scale-125 transition-transform"
            title="Celebrar logro"
          >
            {member.flag || "⚡"}
          </button>
        </div>

        {/* Centro: Avatar + Nombre */}
        <div className="flex flex-col items-center text-center my-auto">
          <div
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${placeStyles.avatarBg} ${placeStyles.ring} flex items-center justify-center font-black text-sm sm:text-base shadow-sm mb-1.5`}
          >
            {member.nombre.substring(0, 2).toUpperCase()}
          </div>
          <span className="text-xs sm:text-sm font-black text-slate-800 line-clamp-1">
            {shortName}
          </span>
          <span className="text-[10px] text-slate-400 line-clamp-1">
            {member.supervisor || "Comunidad ByP"}
          </span>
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
                +{refCount} ref (${refBonus})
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
      {/* 2do a la izquierda */}
      <div className="order-1">{renderCard(second, 2, "h-[220px] sm:h-[240px]")}</div>
      {/* 1ro en el centro elevado */}
      <div className="order-2">{renderCard(first, 1, "h-[250px] sm:h-[275px]")}</div>
      {/* 3ro a la derecha */}
      <div className="order-3">{renderCard(third, 3, "h-[210px] sm:h-[228px]")}</div>
    </div>
  );
}
