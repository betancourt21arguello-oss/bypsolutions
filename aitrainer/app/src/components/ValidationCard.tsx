import { AlertTriangle, CheckCircle2, Clock3, Info, WifiOff } from "lucide-react";
import type { ValidationInfo } from "../types";
import { formatHours, formatVeDateTime } from "../format";

interface ValidationCardProps {
  validation: ValidationInfo;
  minuteError?: string | null;
}

export function ValidationCard({ validation, minuteError }: ValidationCardProps) {
  const tone = (() => {
    switch (validation.status) {
      case "matched":
        return { color: "var(--green)", bg: "rgba(52,211,153,0.12)", Icon: CheckCircle2 };
      case "pending_sync":
      case "reviewing":
        return { color: "var(--amber)", bg: "rgba(251,191,36,0.12)", Icon: AlertTriangle };
      case "minute_offline":
        return { color: "var(--amber)", bg: "rgba(251,191,36,0.12)", Icon: WifiOff };
      case "ttai_ahead":
        return { color: "var(--blue)", bg: "rgba(96,165,250,0.12)", Icon: Info };
      default:
        return { color: "var(--text-3)", bg: "var(--surface-2)", Icon: Clock3 };
    }
  })();
  const Icon = tone.Icon;

  const diffAbs = Math.abs(validation.diff_approved_hours);
  const diffText =
    !validation.minute_ok
      ? "—"
      : diffAbs <= validation.tolerance_hours
      ? "0.00 h"
      : `${validation.diff_approved_hours > 0 ? "+" : "-"}${diffAbs.toFixed(2)} h`;

  return (
    <section className="glass rise p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ background: tone.bg, color: tone.color }}
        >
          <Icon className="h-[18px] w-[18px]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="overline">Estado de sincronizacion</p>
          <h2 className="mt-0.5 text-[15px] font-bold" style={{ color: "var(--text)" }}>
            {validation.title}
          </h2>
          {validation.detail && (
            <p className="mt-0.5 text-xs leading-relaxed" style={{ color: "var(--text-2)" }}>
              {validation.detail}
            </p>
          )}
        </div>
      </div>

      <div
        className="mt-4 grid grid-cols-3 gap-2 rounded-2xl p-3 text-center"
        style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}
      >
        <div>
          <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
            Horas aprobadas
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums" style={{ color: "var(--text)" }}>
            {validation.minute_ok ? formatHours(validation.minute_approved_hours) : "—"}
          </p>
        </div>
        <div className="border-x" style={{ borderColor: "var(--border)" }}>
          <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
            Registros aprobados
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums" style={{ color: "var(--green)" }}>
            {formatHours(validation.ttai_approved_hours)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
            Diferencia
          </p>
          <p
            className="mt-0.5 text-sm font-bold tabular-nums"
            style={{
              color:
                !validation.minute_ok
                  ? "var(--text-3)"
                  : diffAbs <= validation.tolerance_hours
                  ? "var(--green)"
                  : "var(--amber)",
            }}
          >
            {diffText}
          </p>
        </div>
      </div>

      <div
        className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{ color: "var(--text-3)" }}
      >
        <span>Última actualización: {formatVeDateTime(validation.last_synced_at)}</span>
        {minuteError && <span style={{ color: "var(--amber)" }}>Actividad: {minuteError}</span>}
      </div>
    </section>
  );
}
