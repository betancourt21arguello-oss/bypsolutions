import { ComercioAgregado } from "../types";
import { formatearMoneda, formatearHoras } from "../utils/agregar";
import Sparkline from "./Sparkline";
import { ArrowRight } from "lucide-react";

interface CompanyCardProps {
  comercio: ComercioAgregado;
  rank: number;
  medidaLabel: string;
  onSelect: (empresa: string) => void;
}

export default function CompanyCard({
  comercio,
  rank,
  medidaLabel,
  onSelect,
}: CompanyCardProps) {
  const { empresa, totalPersonas, totalHoras, totalPago, mejorPersona, mejorHoras, sparkline } = comercio;

  const rankStyles: Record<number, { badge: string; border: string; bg: string; glow: string }> = {
    1: {
      badge: "bg-gradient-to-br from-amber-400 to-orange-500 text-white",
      border: "border-amber-200",
      bg: "bg-gradient-to-b from-amber-50/90 via-white to-white",
      glow: "shadow-[0_12px_32px_-8px_rgba(245,158,11,0.25)]",
    },
    2: {
      badge: "bg-gradient-to-br from-blue-400 to-blue-600 text-white",
      border: "border-blue-200",
      bg: "bg-gradient-to-b from-blue-50/80 via-white to-white",
      glow: "shadow-[0_8px_24px_-10px_rgba(2,132,199,0.18)]",
    },
    3: {
      badge: "bg-gradient-to-br from-orange-400 to-amber-600 text-white",
      border: "border-orange-200",
      bg: "bg-gradient-to-b from-orange-50/80 via-white to-white",
      glow: "shadow-[0_8px_24px_-10px_rgba(249,115,22,0.16)]",
    },
  };

  const style = rankStyles[rank] || {
    badge: "bg-slate-100 border-slate-200 text-slate-600",
    border: "border-slate-200",
    bg: "bg-white",
    glow: "shadow-sm",
  };

  const podiumIcon = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;

  return (
    <div
      onClick={() => onSelect(empresa)}
      className={`group cursor-pointer relative overflow-hidden rounded-[22px] border ${style.border} ${style.bg} ${style.glow} p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl border-b-4`}
    >
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-blue-500 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      
      <div className="relative z-10 flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs ${style.badge}`}>
            {podiumIcon}
          </span>
          <div>
            <h3 className="text-sm font-black text-slate-900 leading-tight truncate max-w-[160px]">
              {empresa}
            </h3>
            <p className="text-[10px] text-slate-500 font-medium">
              {totalPersonas} persona{totalPersonas !== 1 ? "s" : ""} · {medidaLabel}
            </p>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Total horas</div>
          <div className="text-xl font-black font-mono text-slate-900 leading-none">{formatearHoras(totalHoras)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Total a pagar</div>
          <div className="text-xl font-black font-mono text-emerald-700 leading-none">{formatearMoneda(totalPago)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Promedio / persona</div>
          <div className="text-xl font-black font-mono text-slate-900 leading-none">
            {comercio.promedioHorasPorPersona.toFixed(1)} h
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white border border-slate-100 p-3 shadow-sm mb-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Últimos 14 días
          </span>
          <span className="text-[10px] font-mono font-bold text-blue-600">
            {sparkline.length} días con datos
          </span>
        </div>
        <Sparkline datos={sparkline} width={220} height={32} color="#2563eb" />
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-slate-50/30">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Líder</span>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-600 shadow-xs">
              {mejorPersona ? mejorPersona.split(" ").map((p) => p[0]).join("").toUpperCase() : "?"}
            </div>
            <div>
              <div className="text-xs font-bold text-slate-800 truncate max-w-[120px]">
                {mejorPersona ?? "—"}
              </div>
              <div className="text-[9px] text-slate-500 font-mono">{mejorHoras.toFixed(1)}h</div>
            </div>
          </div>
        </div>
        <span className="text-[10px] font-black text-slate-600 bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-full font-mono">
          ${formatearMoneda(mejorHoras * 3)}
        </span>
      </div>
    </div>
  );
}
