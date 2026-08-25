import { motion } from "framer-motion";
import { ChevronDown, Cpu, Sparkles } from "lucide-react";
import { EquipoMember, ReferralStat } from "../types";
import RobotAvatar from "./RobotAvatar";
import { getNeonLevel, getPago, getReferralBonus, fmt, nombreCorto } from "../utils/neon";

interface AgentProgressHeroProps {
  member: EquipoMember;
  allMembers: EquipoMember[];
  referralStats: ReferralStat[];
  onSelectMember: (name: string) => void;
  onCelebrate: () => void;
}

export default function AgentProgressHero({
  member,
  allMembers,
  referralStats,
  onSelectMember,
  onCelebrate,
}: AgentProgressHeroProps) {
  const parseHours = (v: string | null) => parseFloat(v || "0") || 0;
  const horas = parseHours(member.horas_aprobadas);
  const lvl = getNeonLevel(horas);
  const pagoHoras = getPago(horas);
  const refInfo = getReferralBonus(member.nombre, referralStats);
  const ingresoTotal = pagoHoras + refInfo.bonus;
  const pct = Math.min(100, (horas / 160) * 100);
  const shortName = nombreCorto(member.nombre);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className="relative overflow-hidden rounded-3xl bg-white border border-blue-100 p-5 shadow-[0_8px_30px_-12px_rgba(2,132,199,0.12)]"
    >
      {/* Resplandor pastel ambiental */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full blur-3xl opacity-35"
        style={{ backgroundColor: lvl.hex }}
      />

      {/* Top: Selector de Vista de Agente + Ingreso Total */}
      <div className="relative z-10 flex items-center justify-between gap-3 mb-3">
        <div className="relative inline-flex items-center">
          <select
            value={member.nombre}
            onChange={(e) => onSelectMember(e.target.value)}
            className="appearance-none bg-blue-50/80 hover:bg-blue-100/70 text-slate-800 font-bold text-xs rounded-full pl-3.5 pr-8 py-2 cursor-pointer focus:outline-none border border-blue-200 transition-colors"
          >
            {allMembers.map((m) => (
              <option key={m.nombre} value={m.nombre}>
                {nombreCorto(m.nombre)}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 w-3.5 h-3.5 text-blue-600" />
        </div>

        <button
          onClick={onCelebrate}
          className="flex items-center gap-1.5 rounded-full bg-slate-900 text-white px-3.5 py-2 text-xs font-black transition-transform hover:scale-105 active:scale-95 shadow-sm"
          title="Toca para celebrar"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>{fmt(ingresoTotal)}</span>
          {lvl.rate > 0 && (
            <span className="font-semibold text-slate-300 text-[10px]">
              (${lvl.rate}/h)
            </span>
          )}
        </button>
      </div>

      {/* Centro: RobotAvatar (bot que evoluciona) + Saludo */}
      <div className="relative z-10 flex items-center gap-4 py-1">
        <RobotAvatar horas={horas} size={118} />

        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-black tracking-tight text-slate-900 leading-tight">
            Hola, {shortName} 🤖
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
            Célula {member.supervisor || "Comunidad ByP"} · Androide IA
          </p>

          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-black tracking-widest uppercase ${lvl.badge}`}
            >
              <Cpu className="w-3 h-3" /> {lvl.name}
            </span>
            {refInfo.count > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                +{refInfo.count} ref (${refInfo.bonus})
              </span>
            )}
          </div>
          <p className={`text-[11px] mt-1.5 font-bold ${lvl.text}`}>{lvl.tag}</p>
        </div>
      </div>

      {/* SINCRONIZACIÓN DE RED NEURAL — barra con pulso láser de luz */}
      <div className="relative z-10 mt-4 pt-3 border-t border-slate-100">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            Sincronización del Androide
          </span>
          <span className={`text-[11px] font-mono font-black ${lvl.text}`}>
            Carga de Red: {horas.toFixed(0)}/160h ⚡
          </span>
        </div>

        <div className="relative h-4 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
          {/* Barra de progreso */}
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 1.4, ease: "easeOut" }}
            className={`relative h-full rounded-full bg-gradient-to-r ${lvl.barGradient}`}
          >
            {/* Pulso láser de luz continua */}
            <div className="absolute inset-0 overflow-hidden rounded-full">
              <div className="laser-sweep" />
            </div>
          </motion.div>

          {/* Marcadores 100h / 140h */}
          {[100, 140].map((mark) => (
            <div
              key={mark}
              className="absolute top-0 bottom-0 w-0.5 bg-white/90"
              style={{ left: `${(mark / 160) * 100}%` }}
            />
          ))}
        </div>

        {/* Hitos */}
        <div className="flex justify-between mt-1.5 text-[9.5px] font-mono font-bold">
          <span className="text-slate-400">0h</span>
          <span className={horas >= 100 ? "text-blue-600" : "text-slate-400"}>100h ($2.0/h)</span>
          <span className={horas >= 140 ? "text-violet-600" : "text-slate-400"}>140h ($2.5/h)</span>
          <span className={horas >= 160 ? "text-amber-600" : "text-slate-400"}>160h Élite ($2.8/h)</span>
        </div>
      </div>
    </motion.div>
  );
}
