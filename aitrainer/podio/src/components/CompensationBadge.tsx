import { CompensationInfo, EquipoMember } from "../types";
import { getCompensationInfo, formatCurrency } from "../utils/compensation";
import { META_MENSUAL_HORAS, TARIFA_EXCEDENTE, TARIFA_RACHA } from "../utils/tarifas";

type MiembroSalario = Pick<EquipoMember, "horas_aprobadas" | "prev_month" | "racha">;

interface Props {
  /** Fila del miembro (las horas del mes se derivan con prev_month y racha). */
  member: MiembroSalario;
  size?: "sm" | "md" | "lg";
  showPayment?: boolean;
  showProgress?: boolean;
}

/**
 * Badge de compensación con el sistema de rachas:
 *   base $2.00/h · racha (visual, sin cambio de tarifa) · meta 100h $2.50/h +
 *   $3.3344/h por hora extra.
 */
export default function CompensationBadge({
  member,
  size = "md",
  showPayment = true,
  showProgress = true,
}: Props) {
  const info: CompensationInfo = getCompensationInfo(member);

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
        {showPayment && (
          <div className="text-right">
            <div className={`${info.color.text} font-black ${sizeClasses.payment} leading-none`}>{formatCurrency(info.payment)}</div>
            <div className="text-[9px] text-slate-500 font-mono mt-0.5">${info.rate.toFixed(2)}/h</div>
          </div>
        )}
      </div>

      {showProgress && (
        <div className="mt-2.5">
          {info.level === 3 ? (
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[9px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                META {META_MENSUAL_HORAS}h ALCANZADA
              </span>
              <span className="text-[9px] text-slate-500">
                {info.horas.toFixed(1)}h • ${TARIFA_RACHA.toFixed(2)}/h + ${TARIFA_EXCEDENTE.toFixed(4)}/h extra
              </span>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-[9px] font-mono text-slate-500 mb-1">
                <span>
                  {info.horas.toFixed(1)}h / {META_MENSUAL_HORAS}h
                </span>
                <span className={info.level === 2 ? "text-emerald-600 font-bold" : "text-blue-600 font-bold"}>
                  {info.hoursToNext.toFixed(1)}h → ${TARIFA_RACHA.toFixed(2)}/h
                </span>
              </div>
              <div
                className={`h-1.5 bg-white rounded-full overflow-hidden border ${
                  info.level === 2 ? "border-emerald-100" : "border-blue-100"
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    info.level === 2
                      ? "bg-gradient-to-r from-emerald-400 to-teal-500"
                      : "bg-gradient-to-r from-blue-400 to-sky-400"
                  }`}
                  style={{ width: `${info.progressPercent}%` }}
                />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
