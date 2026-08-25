import { CompensationInfo } from "../types";
import { getCompensationInfo, formatCurrency } from "../utils/compensation";

interface Props {
  horas: number;
  size?: "sm" | "md" | "lg";
  showPayment?: boolean;
  showProgress?: boolean;
}

export default function CompensationBadge({ horas, size = "md", showPayment = true, showProgress = true }: Props) {
  const info: CompensationInfo = getCompensationInfo(horas);

  const sizeClasses = {
    sm: {
      container: "p-2.5 rounded-xl",
      emoji: "text-[14px]",
      label: "text-[10px]",
      sub: "text-[9px]",
      payment: "text-[11px]",
    },
    md: {
      container: "p-3 rounded-xl",
      emoji: "text-[16px]",
      label: "text-[11px]",
      sub: "text-[10px]",
      payment: "text-[13px]",
    },
    lg: {
      container: "p-4 rounded-2xl",
      emoji: "text-[20px]",
      label: "text-[13px]",
      sub: "text-[11px]",
      payment: "text-[15px]",
    },
  }[size];

  return (
    <div className={`border ${info.color.border} ${info.color.bg} ${sizeClasses.container} transition-all`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`${sizeClasses.emoji}`}>{info.emoji}</span>
          <div>
            <div className={`font-bold ${info.color.text} ${sizeClasses.label} leading-none`}>{info.label}</div>
            <div className={`text-slate-500 font-medium ${sizeClasses.sub} leading-tight mt-0.5`}>{info.subLabel}</div>
          </div>
        </div>
        {showPayment && info.level > 0 && (
          <div className="text-right">
            <div className={`${info.color.text} font-black ${sizeClasses.payment} leading-none`}>{formatCurrency(info.payment)}</div>
            <div className="text-[9px] text-slate-500 font-mono mt-0.5">${info.rate.toFixed(2)}/h</div>
          </div>
        )}
      </div>

      {showProgress && (
        <div className="mt-2.5">
          {info.level === 0 ? (
            <>
              <div className="flex justify-between text-[9px] font-mono text-slate-500 mb-1">
                <span>{horas.toFixed(1)}h / {info.nextLevelAt}h</span>
                <span>{info.hoursToNext.toFixed(1)}h restantes</span>
              </div>
              <div className="h-1.5 bg-white rounded-full overflow-hidden border border-slate-100">
                <div className="h-full bg-gradient-to-r from-blue-400 to-sky-400 rounded-full transition-all duration-700" style={{ width: `${info.progressPercent}%` }} />
              </div>
            </>
          ) : info.level === 1 ? (
            <>
              <div className="flex justify-between text-[9px] font-mono text-slate-500 mb-1">
                <span>Nivel 1 completo • {horas.toFixed(1)}h</span>
                <span className="text-blue-600 font-bold">+{(info.hoursToNext).toFixed(1)}h → Nivel 2</span>
              </div>
              <div className="h-1.5 bg-white rounded-full overflow-hidden border border-blue-100">
                <div className="h-full bg-blue-500 rounded-full" style={{ width: `100%` }} />
              </div>
            </>
          ) : info.level === 2 ? (
            <>
              <div className="flex justify-between text-[9px] font-mono text-slate-500 mb-1">
                <span>{horas.toFixed(1)}h / 160h</span>
                <span className="text-violet-600 font-bold">{info.hoursToNext.toFixed(1)}h → Nivel 3</span>
              </div>
              <div className="h-1.5 bg-white rounded-full overflow-hidden border border-violet-100">
                <div className="h-full bg-gradient-to-r from-violet-500 to-indigo-400 rounded-full transition-all duration-700" style={{ width: `${info.progressPercent}%` }} />
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">ELITE MÁXIMO DESBLOQUEADO</span>
              <span className="text-[9px] text-slate-500">{horas.toFixed(1)}h • Tarifa máxima $2.80/h</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
