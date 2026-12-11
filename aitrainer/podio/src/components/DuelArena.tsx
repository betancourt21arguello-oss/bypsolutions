import { useState } from "react";
import { Zap, Swords, Flame, Trophy, TrendingUp, Sparkles } from "lucide-react";
import { EquipoMember } from "../types";
import { nombreCorto, getHorasMes } from "../utils/neon";
import { nombreVisible } from "../utils/nombre";
import TierBadge from "./TierBadge";

interface DuelArenaProps {
  members: EquipoMember[];
}

export default function DuelArena({ members }: DuelArenaProps) {
  const [contenderA, setContenderA] = useState<string>("");
  const [contenderB, setContenderB] = useState<string>("");

  const parseHours = (val: string | null) => parseFloat(val || "0") || 0;

  // Find the selected members
  const memberA = members.find((m) => m.nombre === contenderA);
  const memberB = members.find((m) => m.nombre === contenderB);

  // Fallback options
  const availableOptionsA = members.filter((m) => m.nombre !== contenderB);
  const availableOptionsB = members.filter((m) => m.nombre !== contenderA);

  // Set initial choices if empty
  if (!contenderA && members.length > 0) {
    setContenderA(members[0].nombre);
  }
  if (!contenderB && members.length > 1) {
    setContenderB(members[1].nombre);
  }

  // El duelo compara la producción DEL MES de cada contendiente.
  const hoursA = memberA ? getHorasMes(memberA) : 0;
  const hoursB = memberB ? getHorasMes(memberB) : 0;
  // La eficacia se calcula sobre los acumulados de la fila: no hay prev_month
  // para las horas desaprobadas, así que no se pueden netear.
  const rawHoursA = memberA ? parseHours(memberA.horas_aprobadas) : 0;
  const rawHoursB = memberB ? parseHours(memberB.horas_aprobadas) : 0;
  const noApprovedA = memberA ? parseHours(memberA.no_aprobadas) : 0;
  const noApprovedB = memberB ? parseHours(memberB.no_aprobadas) : 0;

  const totalA = rawHoursA + noApprovedA;
  const totalB = rawHoursB + noApprovedB;

  const ratioA = totalA > 0 ? Math.round((rawHoursA / totalA) * 100) : 100;
  const ratioB = totalB > 0 ? Math.round((rawHoursB / totalB) * 100) : 100;

  const diff = Math.abs(hoursA - hoursB);
  const leader = hoursA > hoursB ? memberA : hoursB > hoursA ? memberB : null;
  const chaser = hoursA > hoursB ? memberB : hoursB > hoursA ? memberA : null;

  // Generate a fun minimalist gaming competitive text
  const getDuelSlogan = () => {
    if (!memberA || !memberB) return "Selecciona dos contendientes para iniciar el duelo de productividad.";
    if (hoursA === hoursB) {
      return `🤝 ¡Empate técnico perfecto! Ambos registran exactamente ${hoursA}h aprobadas. ¡Competencia extrema!`;
    }
    return `🎯 ${leader ? nombreVisible(leader.nombre) : "—"} lleva el liderazgo con una ventaja de +${diff.toFixed(1)}h sobre ${chaser ? nombreVisible(chaser.nombre) : "—"}. ¡A apretar el paso!`;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-zinc-900 bg-zinc-950 p-5 shadow-xl text-zinc-100">
      {/* Background radial highlight */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 rounded-full bg-violet-600/5 blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-violet-950/40 border border-violet-800/40 rounded-lg text-violet-400">
            <Swords className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold tracking-tight">Arena de Competición</h3>
            <p className="text-[11px] text-zinc-500">Compara la productividad de dos contendientes en directo</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-950/20 border border-red-900/30 text-red-400 text-[10px] font-mono font-bold uppercase tracking-wider animate-pulse">
          <Zap className="w-3 h-3 text-red-400" /> Modo Versus
        </div>
      </div>

      {/* Duel Slogan Card */}
      <div className="mb-6 p-3 rounded-xl border border-violet-900/20 bg-violet-950/10 text-center">
        <p className="text-xs text-violet-200 font-medium">
          {getDuelSlogan()}
        </p>
      </div>

      {/* Selector and comparison cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative">
        {/* Center VS Indicator */}
        <div className="absolute left-1/2 top-[55px] md:top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 hidden sm:flex items-center justify-center w-8 h-8 rounded-full bg-zinc-950 border border-zinc-800 shadow-xl">
          <span className="text-xs font-black italic text-zinc-500 tracking-wider">VS</span>
        </div>

        {/* Contender A */}
        <div className={`p-4 rounded-xl border transition-all duration-300 ${
          hoursA >= hoursB 
            ? "border-amber-500/20 bg-amber-950/5 shadow-inner" 
            : "border-zinc-900 bg-zinc-950"
        }`}>
          {/* Selector */}
          <div className="mb-4">
            <label className="block text-[10px] uppercase font-bold text-zinc-500 mb-1 font-mono">Contendiente Alfa</label>
            <select
              value={contenderA}
              onChange={(e) => setContenderA(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-medium focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            >
              {availableOptionsA.map((m) => (
                <option key={m.nombre} value={m.nombre}>
                  {nombreCorto(m.nombre)}
                </option>
              ))}
            </select>
          </div>

          {memberA ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-zinc-200">{nombreCorto(memberA.nombre)}</span>
                    <TierBadge tier={memberA.tier} rango={memberA.tierRango} />
                    {hoursA >= hoursB && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono block">Supervisor: {memberA.supervisor || "N/A"}</span>
                </div>
                <span className="text-xl">🎯</span>
              </div>

              {/* Stat Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono text-zinc-400">
                  <span>Horas del mes</span>
                  <span className="font-bold text-zinc-200">{hoursA.toFixed(1)}h</span>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-violet-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (hoursA / Math.max(hoursA, hoursB, 1)) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Grid Mini Stats */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-zinc-900/40 p-2 rounded-lg border border-zinc-900">
                  <span className="block text-[9px] uppercase font-mono text-zinc-500">No Aprobadas</span>
                  <span className="text-xs font-bold font-mono text-red-400 mt-0.5 block">{noApprovedA}h</span>
                </div>
                <div className="bg-zinc-900/40 p-2 rounded-lg border border-zinc-900">
                  <span className="block text-[9px] uppercase font-mono text-zinc-500 flex items-center justify-center gap-0.5">
                    <Flame className="w-2.5 h-2.5 text-red-500" /> Eficacia
                  </span>
                  <span className="text-xs font-bold font-mono text-emerald-400 mt-0.5 block">{ratioA}%</span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 text-center py-6">Selecciona un contendiente</p>
          )}
        </div>

        {/* Contender B */}
        <div className={`p-4 rounded-xl border transition-all duration-300 ${
          hoursB >= hoursA 
            ? "border-amber-500/20 bg-amber-950/5 shadow-inner" 
            : "border-zinc-900 bg-zinc-950"
        }`}>
          {/* Selector */}
          <div className="mb-4">
            <label className="block text-[10px] uppercase font-bold text-zinc-500 mb-1 font-mono">Contendiente Omega</label>
            <select
              value={contenderB}
              onChange={(e) => setContenderB(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 font-medium focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            >
              {availableOptionsB.map((m) => (
                <option key={m.nombre} value={m.nombre}>
                  {nombreCorto(m.nombre)}
                </option>
              ))}
            </select>
          </div>

          {memberB ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-zinc-200">{nombreCorto(memberB.nombre)}</span>
                    <TierBadge tier={memberB.tier} rango={memberB.tierRango} />
                    {hoursB >= hoursA && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono block">Supervisor: {memberB.supervisor || "N/A"}</span>
                </div>
                <span className="text-xl">🎯</span>
              </div>

              {/* Stat Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono text-zinc-400">
                  <span>Horas del mes</span>
                  <span className="font-bold text-zinc-200">{hoursB.toFixed(1)}h</span>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-violet-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (hoursB / Math.max(hoursA, hoursB, 1)) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Grid Mini Stats */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-zinc-900/40 p-2 rounded-lg border border-zinc-900">
                  <span className="block text-[9px] uppercase font-mono text-zinc-500">No Aprobadas</span>
                  <span className="text-xs font-bold font-mono text-red-400 mt-0.5 block">{noApprovedB}h</span>
                </div>
                <div className="bg-zinc-900/40 p-2 rounded-lg border border-zinc-900">
                  <span className="block text-[9px] uppercase font-mono text-zinc-500 flex items-center justify-center gap-0.5">
                    <Flame className="w-2.5 h-2.5 text-red-500" /> Eficacia
                  </span>
                  <span className="text-xs font-bold font-mono text-emerald-400 mt-0.5 block">{ratioB}%</span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500 text-center py-6">Selecciona un contendiente</p>
          )}
        </div>
      </div>

      {/* Duel statistics overlay comparison lines */}
      {memberA && memberB && (
        <div className="mt-5 pt-4 border-t border-zinc-900/60 flex flex-wrap gap-4 items-center justify-between text-[11px] font-mono text-zinc-400">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            <span>Productividad Combinada: <strong className="text-zinc-200">{(hoursA + hoursB).toFixed(1)}h</strong></span>
          </div>
          <div className="flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Diferencia de Eficacia: <strong className="text-zinc-200">{Math.abs(ratioA - ratioB)}%</strong></span>
          </div>
        </div>
      )}
    </div>
  );
}
