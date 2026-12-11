import { useState } from "react";
import { motion } from "framer-motion";
import { Crown, ChevronDown, CheckCircle2, XCircle, Users } from "lucide-react";
import { EquipoMember, ReferralStat } from "../types";
import { getNeonLevel, getPago, getIngresoTotal, getReferralBonus, getHorasMes, fmt, nombreCorto } from "../utils/neon";
import { inicialesNombre } from "../utils/nombre";
import TierBadge from "./TierBadge";

interface HallOfFameProps {
  members: EquipoMember[];
  currentAgentName: string;
  referralStats: ReferralStat[];
  onSelectAgent: (name: string) => void;
}

const listVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};
const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

export default function HallOfFame({
  members,
  currentAgentName,
  referralStats,
  onSelectAgent,
}: HallOfFameProps) {
  const [expanded, setExpanded] = useState(false);
  const parseHours = (v: string | null) => parseFloat(v || "0") || 0;

  // Ordenar por INGRESO TOTAL (horas + bono referidos)
  const ranked = [...members]
    .map((m) => {
      const horasTotales = parseHours(m.horas_aprobadas);
      // `horas` = horas del MES CORRIENTE (horas_aprobadas − prev_month). Se usa
      // para el número que se muestra y para el nivel/tarifa del badge.
      const horas = getHorasMes(m);
      const noApr = parseHours(m.no_aprobadas);
      // El pago depende de la racha semanal activa (o de la meta de 100h).
      const pagoHoras = getPago(m).pagoTotal;
      const refInfo = getReferralBonus(m.nombre, referralStats);
      return {
        member: m,
        horas,
        horasTotales,
        noApr,
        pagoHoras,
        refBonus: refInfo.bonus,
        refCount: refInfo.count,
        ingresoTotal: getIngresoTotal(m, referralStats),
        // Eficacia = aprobadas / (aprobadas + desaprobadas). Se mantiene sobre
        // los valores ACUMULADOS de la fila porque no existe un prev_month para
        // las horas desaprobadas, así que no hay con qué netearlas.
        eficacia:
          horasTotales + noApr > 0
            ? Math.round((horasTotales / (horasTotales + noApr)) * 100)
            : 100,
      };
    })
    .sort((a, b) => b.ingresoTotal - a.ingresoTotal);

  const leader = ranked[0];
  if (!leader) return null;

  const myIndex = ranked.findIndex((r) => r.member.nombre === currentAgentName);
  const myPos = myIndex >= 0 ? myIndex + 1 : null;

  const rest = ranked.slice(1);
  const visible = expanded ? rest : rest.slice(0, 5);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
          <Crown className="w-3.5 h-3.5 text-amber-500" /> Salón de la Fama · Ranking por Ingresos
        </h3>
        {myPos && (
          <span className="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 rounded-full px-2.5 py-1">
            Tu posición: #{myPos} de {members.length}
          </span>
        )}
      </div>

      {/* FICHA DEL LÍDER #1 — dorada clara con resplandor */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.45 }}
        onClick={() => onSelectAgent(leader.member.nombre)}
        className="relative overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-amber-50/60 p-5 shadow-[0_12px_32px_-12px_rgba(245,158,11,0.25)] cursor-pointer"
      >
        <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-amber-200/40 blur-2xl" />

        <div className="relative flex items-center gap-3.5 mb-4">
          <div className="relative">
            <div className="w-13 h-13 w-[52px] h-[52px] rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center font-black text-white text-base shadow-sm">
              {inicialesNombre(leader.member.nombre)}
            </div>
            <motion.span
              className="absolute -top-3 left-1/2 -translate-x-1/2 text-lg"
              animate={{ y: [0, -3, 0] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            >
              👑
            </motion.span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-black text-slate-900">
              <span className="truncate">{nombreCorto(leader.member.nombre)}</span>
              <TierBadge tier={leader.member.tier} rango={leader.member.tierRango} headmountPropio={leader.member.headmount_propio} />
            </div>
            <div className="text-xs text-slate-500">
              Célula {leader.member.supervisor || "Comunidad ByP"} · #1 en Ingresos
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-black font-mono text-amber-700 leading-none">
              {fmt(leader.ingresoTotal)}
            </div>
            <div className="text-[10px] text-amber-600/80 font-mono mt-0.5">
              ingreso total estimado
            </div>
          </div>
        </div>

        {/* Méritos del #1 */}
        <div className="relative grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white border border-amber-200/70 p-2.5 text-center shadow-xs">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mx-auto mb-1" />
            <div className="text-xs font-black font-mono text-slate-900">
              {leader.horas.toFixed(1)}h
            </div>
            <div className="text-[8.5px] text-slate-500 uppercase font-bold">
              Horas (${getPago(leader.member).pagoTotal})
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-amber-200/70 p-2.5 text-center shadow-xs">
            <XCircle className="w-3.5 h-3.5 text-rose-500 mx-auto mb-1" />
            <div className="text-xs font-black font-mono text-slate-900">
              {leader.noApr.toFixed(1)}h
            </div>
            <div className="text-[8.5px] text-slate-500 uppercase font-bold">
              {leader.eficacia}% Eficacia
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-amber-200/70 p-2.5 text-center shadow-xs">
            <Users className="w-3.5 h-3.5 text-blue-600 mx-auto mb-1" />
            <div className="text-xs font-black font-mono text-slate-900">
              {leader.refCount} ref
            </div>
            <div className="text-[8.5px] text-emerald-600 uppercase font-bold">
              +${leader.refBonus} bono
            </div>
          </div>
        </div>
      </motion.div>

      {/* LISTA APILADA (CERO TABLAS) */}
      <motion.div
        key={expanded ? "expanded" : "collapsed"}
        variants={listVariants}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true }}
        className="flex flex-col gap-2.5"
      >
        {visible.map((item, i) => {
          const rank = i + 2;
          const lvl = getNeonLevel(item.horas, item.member.racha?.enRacha, item.member.tier);
          const isMe = item.member.nombre === currentAgentName;

          return (
            <motion.div
              key={item.member.nombre}
              variants={itemVariants}
              onClick={() => onSelectAgent(item.member.nombre)}
              className={`flex items-center justify-between rounded-2xl px-4 py-3.5 cursor-pointer transition-all border ${
                isMe
                  ? "bg-blue-50/90 border-blue-400 ring-2 ring-blue-300/40 shadow-sm"
                  : "bg-white border-slate-100 hover:border-blue-200 shadow-[0_2px_10px_-4px_rgba(2,132,199,0.06)]"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-7 text-center font-mono font-black text-xs shrink-0 ${
                    rank === 2
                      ? "text-slate-500"
                      : rank === 3
                      ? "text-orange-600"
                      : "text-slate-400"
                  }`}
                >
                  #{rank}
                </span>

                <div
                  className="w-10 h-10 rounded-2xl flex items-center justify-center font-black text-xs shrink-0 border shadow-xs"
                  style={{
                    backgroundColor: lvl.hexSoft,
                    borderColor: lvl.hex + "44",
                    color: lvl.hex,
                  }}
                >
                  {inicialesNombre(item.member.nombre)}
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-sm font-bold truncate ${
                      isMe ? "text-blue-900" : "text-slate-800"
                    }`}
                  >
                    {nombreCorto(item.member.nombre)}{" "}
                    <TierBadge tier={item.member.tier} rango={item.member.tierRango} headmountPropio={item.member.headmount_propio} className="ml-0.5" />
                    {isMe && (
                      <span className="text-[9.5px] font-black text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded-full ml-1">
                        TÚ
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {item.member.supervisor || "Comunidad ByP"} · {item.horas.toFixed(0)}h
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-base font-black font-mono text-slate-900 leading-none">
                  {fmt(item.ingresoTotal)}
                </div>
                <div className="flex items-center justify-end gap-1 mt-1">
                  <span
                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${lvl.badge}`}
                  >
                    {lvl.name}
                  </span>
                  {item.refBonus > 0 && (
                    <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200">
                      +${item.refBonus}
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {rest.length > 5 && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full py-2.5 rounded-2xl bg-white border border-blue-100 text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-blue-50/50 transition-colors flex items-center justify-center gap-1.5 shadow-xs"
        >
          {expanded ? "Ver menos" : `Ver todos (${members.length})`}
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      )}
    </div>
  );
}
