import { useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle, Clock } from "lucide-react";
import { ReferralStat } from "../types";
import { nombreCorto } from "../utils/neon";
import { formatCurrency } from "../utils/compensation";

interface ReferralMiniCardsProps {
  referralStats: ReferralStat[];
  currentAgentName: string;
}

export default function ReferralMiniCards({
  referralStats,
  currentAgentName,
}: ReferralMiniCardsProps) {
  const [showAllTeam, setShowAllTeam] = useState(false);

  const firstName = currentAgentName.split(" ")[0].toLowerCase();
  const currentAgentStat = referralStats.find(
    (s) =>
      s.referrerName.toLowerCase() === currentAgentName.toLowerCase() ||
      s.referrerName.toLowerCase().includes(firstName)
  );

  const totalEarned = referralStats.reduce((sum, s) => sum + s.bonusTotal, 0);
  const agentEarned = currentAgentStat?.bonusTotal || 0;

  const displayRecruits = showAllTeam
    ? referralStats.flatMap((s) => s.referidos)
    : currentAgentStat?.referidos.length
    ? currentAgentStat.referidos
    : referralStats.flatMap((s) => s.referidos).slice(0, 8);

  const displayedAmount =
    !showAllTeam && currentAgentStat ? agentEarned : totalEarned;

  return (
    <div className="space-y-3">
      {/* Tarjeta horizontal ancha: 💰 Invita y gana. Llevas $X ganados */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="flex items-center justify-between rounded-3xl bg-white border border-blue-100 p-4 shadow-[0_4px_20px_-10px_rgba(2,132,199,0.1)]"
      >
        <div className="flex items-center gap-3">
          <span className="text-2xl">💰</span>
          <div>
            <h4 className="text-sm font-black text-slate-900">
              Invita y gana.{" "}
              <span className="text-emerald-600 font-black">
                Llevas {formatCurrency(displayedAmount)} ganados
              </span>
            </h4>
            <p className="text-[11px] text-slate-400 font-medium">
              $0.20/h por cada referido con 51h+ este mes
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowAllTeam(!showAllTeam)}
          className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 transition-colors shrink-0"
        >
          {showAllTeam ? "Ver míos" : "Ver equipo"}
        </button>
      </motion.div>

      {/* Grid 2 columnas de mini tarjetas (nombre + check verde) */}
      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true }}
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
        className="grid grid-cols-2 gap-2.5"
      >
        {displayRecruits.map((recruit) => {
          const ok = (recruit.horas_aprobadas_mock || 0) >= 100;
          const name = nombreCorto(recruit.full_name);
          return (
            <motion.div
              key={recruit.id}
              variants={{
                hidden: { opacity: 0, y: 8 },
                show: { opacity: 1, y: 0 },
              }}
              className={`flex items-center justify-between rounded-2xl px-3.5 py-3 border transition-all ${
                ok
                  ? "bg-emerald-50/80 border-emerald-200 text-slate-900"
                  : "bg-white border-slate-100 text-slate-600"
              }`}
            >
              <span className="text-xs font-bold truncate pr-2">{name}</span>
              {ok ? (
                <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              )}
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
