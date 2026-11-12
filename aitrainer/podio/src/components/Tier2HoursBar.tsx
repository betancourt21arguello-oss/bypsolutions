import { TtapiRejectedClip } from "../types";

interface Tier2HoursBarProps {
  accepted: number;
  pending: number;
  rejected: number;
  total: number;
  rejectedClips: TtapiRejectedClip[];
  feedbackRejected: string | null;
}

const C = {
  accepted: "bg-emerald-500 border-emerald-600 text-emerald-900",
  pending: "bg-amber-300 border-amber-500 text-amber-900",
  rejected: "bg-rose-500 border-rose-600 text-rose-900",
};

function pct(part: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, (part / total) * 100));
}

export default function Tier2HoursBar({
  accepted,
  pending,
  rejected,
  total,
  rejectedClips,
  feedbackRejected,
}: Tier2HoursBarProps) {
  const hasData = total > 0;
  const pAccepted = pct(accepted, total);
  const pPending = pct(pending, total);
  const pRejected = pct(rejected, total);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
          Horas cargadas del API
        </span>
        <span className="text-xs font-mono font-black text-slate-900">
          {total.toFixed(2)} h
        </span>
      </div>

      <div className="relative h-3 rounded-full border border-slate-200 overflow-hidden mb-2">
        {hasData && pAccepted > 0 && (
          <div
            className={`absolute inset-y-0 left-0 ${C.accepted}`}
            style={{ width: `${pAccepted}%` }}
            title={`Accepted: ${accepted.toFixed(2)} h`}
          />
        )}
        {hasData && pPending > 0 && (
          <div
            className={`absolute inset-y-0 ${C.pending}`}
            style={{
              left: `${pAccepted}%`,
              width: `${pPending}%`,
            }}
            title={`Pending: ${pending.toFixed(2)} h`}
          />
        )}
        {hasData && pRejected > 0 && (
          <div
            className={`absolute inset-y-0 ${C.rejected}`}
            style={{
              left: `${pAccepted + pPending}%`,
              width: `${pRejected}%`,
            }}
            title={`Rejected: ${rejected.toFixed(2)} h`}
          />
        )}
        {!hasData && (
          <div className="inset-0 flex items-center justify-center text-[10px] text-slate-400">
            Sin datos de API
          </div>
        )}
      </div>

      <div className="flex justify-between text-[9px] font-mono font-bold mb-2">
        <span className={`text-emerald-700`}>
          Accepted {accepted.toFixed(2)}h
        </span>
        <span className={`text-amber-700`}>
          Pending {pending.toFixed(2)}h
        </span>
        <span className={`text-rose-700`}>
          Rejected {rejected.toFixed(2)}h
        </span>
      </div>

      {feedbackRejected && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-2">
          <div className="flex items-start gap-1.5 mb-1">
            <span className="text-[9px] font-bold text-rose-800">
              Feedback rechazado:
            </span>
            <span className="text-xs text-rose-700 italic">
              "{feedbackRejected}"
            </span>
          </div>
          {rejectedClips.length > 0 && (
            <div className="space-y-1">
              <span className="text-[9px] font-bold text-rose-800 mb-1">
                Clips rechazados ({rejectedClips.length}):
              </span>
              {rejectedClips.slice(0, 5).map((c) => (
                <div
                  key={c.recording_id}
                  className="flex items-center justify-between text-[9px] font-mono text-slate-600"
                >
                  <span title={c.file_name ?? ""}>
                    {c.file_name ? c.file_name.slice(0, 24) : c.recording_id}
                  </span>
                  <span className="text-rose-600">
                    {c.duration_hours != null
                      ? c.duration_hours.toFixed(2) + " h"
                      : "—"}
                  </span>
                </div>
              ))}
              {rejectedClips.length > 5 && (
                <span className="text-[9px] text-slate-400">
                  … y {rejectedClips.length - 5} más
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
