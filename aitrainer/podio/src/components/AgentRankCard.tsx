import { Crown, Zap, Flame, Star } from "lucide-react";
import { EquipoMember } from "../types";
import { getVisualLevelColor } from "../utils/compensation";
import { getTierMeta } from "../utils/tiers";
import { nombreCorto, getHorasMes } from "../utils/neon";
import { inicialesNombre } from "../utils/nombre";
import TierBadge from "./TierBadge";

interface AgentRankCardProps {
  member: EquipoMember;
  rank: number;
  isCurrentAgent?: boolean;
  onSelectAgent?: (name: string) => void;
}

export default function AgentRankCard({
  member,
  rank,
  isCurrentAgent = false,
  onSelectAgent,
}: AgentRankCardProps) {
  // Horas del MES CORRIENTE (horas_aprobadas − prev_month): el nivel, la tarifa
  // y el número que se muestra deben reflejar solo la producción del mes.
  const horas = getHorasMes(member);
  const enRacha = member.racha?.enRacha ?? false;
  const visual = getVisualLevelColor(
    horas,
    enRacha,
    member.tier,
    undefined,
    member.tierRango
  );
  const metaHoras = getTierMeta(member.tier ?? 1).metaHoras;

  // Short display name (primer nombre + inicial del segundo)
  const shortName = nombreCorto(member.nombre);

  // Level mini badge icon
  const getLevelIcon = () => {
    if (horas >= metaHoras) return <Crown className="w-3.5 h-3.5" />;
    if (enRacha) return <Flame className="w-3.5 h-3.5" />;
    if (horas > 0) return <Zap className="w-3.5 h-3.5" />;
    return <Star className="w-3.5 h-3.5" />;
  };

  return (
    <div
      onClick={() => onSelectAgent && onSelectAgent(member.nombre)}
      className={`group flex items-center justify-between rounded-2xl p-4 transition-all duration-300 cursor-pointer ${
        isCurrentAgent
          ? "bg-slate-900 text-white shadow-lg ring-2 ring-blue-500/30"
          : "bg-white text-slate-800 border border-slate-100 hover:border-slate-200 shadow-[0_2px_12px_-4px_rgba(30,41,59,0.04)]"
      }`}
    >
      {/* IZQUIERDA: Posición (#1, #2...) y Avatar circular */}
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`w-7 text-center font-mono font-black text-xs shrink-0 ${
            rank === 1
              ? "text-amber-500"
              : rank === 2
              ? "text-slate-400"
              : rank === 3
              ? "text-orange-500"
              : isCurrentAgent
              ? "text-slate-400"
              : "text-slate-400"
          }`}
        >
          #{rank}
        </span>

        <div
          className={`relative w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
            horas >= metaHoras
              ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white"
              : enRacha
              ? "bg-gradient-to-br from-emerald-500 to-teal-500 text-white"
              : isCurrentAgent
              ? "bg-slate-800 text-slate-300"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {inicialesNombre(member.nombre)}
        </div>

        {/* CENTRO: Nombre corto y nombre del Supervisor en texto diminuto (text-xs text-gray-400) */}
        <div className="min-w-0 pr-2">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-semibold text-sm truncate ${
                isCurrentAgent ? "text-white" : "text-slate-800"
              }`}
            >
              {shortName}
            </span>
            <TierBadge tier={member.tier} rango={member.tierRango} headmountPropio={member.headmount_propio} />
          </div>
          <div className="text-xs text-gray-400 truncate">
            {member.supervisor || "Comunidad ByP"}
          </div>
        </div>
      </div>

      {/* DERECHA: Total de horas en texto grande (font-bold) y badge/icono con el color del nivel alcanzado */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="text-right">
          <div
            className={`text-base font-bold font-mono tracking-tight leading-none ${
              isCurrentAgent ? "text-white" : "text-slate-900"
            }`}
          >
            {horas.toFixed(0)}
            <span className="text-xs font-normal text-gray-400">h</span>
          </div>
        </div>

        {/* Pequeño badge/icono con el color del nivel alcanzado */}
        <div
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${visual.badgeClass}`}
        >
          {getLevelIcon()}
          <span className="hidden sm:inline">{visual.tier}</span>
        </div>
      </div>
    </div>
  );
}
