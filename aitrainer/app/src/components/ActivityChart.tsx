import type { DailyPoint } from "../types";
import { formatYmdWeekday } from "../format";

interface ActivityChartProps {
  points: DailyPoint[];
  isCurrentMonth: boolean;
  sourceLabel: string;
}

export function ActivityChart({ points, isCurrentMonth, sourceLabel }: ActivityChartProps) {
  const maxHours = Math.max(
    1,
    ...points.map((p) => p.approved_hours + p.pending_hours + p.rejected_hours || p.recorded_hours),
  );
  const totalHours = points.reduce((acc, p) => acc + p.recorded_hours, 0);

  return (
    <section className="glass rise p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="overline">Actividad diaria</p>
          <h2 className="mt-0.5 text-[15px] font-bold" style={{ color: "var(--text)" }}>
            {isCurrentMonth ? "Últimos 7 días" : "Días con actividad"}
          </h2>
        </div>
        <span className="chip tabular-nums">{totalHours.toFixed(2)} h · {sourceLabel}</span>
      </div>

      {points.length === 0 ? (
        <p className="py-8 text-center text-xs" style={{ color: "var(--text-3)" }}>
          Sin grabaciones registradas en este rango.
        </p>
      ) : (
        <div
          className="mt-5 grid items-end gap-2"
          style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}
        >
          {points.map((p) => {
            const total = Math.max(p.recorded_hours, p.approved_hours + p.pending_hours + p.rejected_hours);
            const heightPct = total > 0 ? Math.max(10, Math.round((total / maxHours) * 100)) : 4;
            const appPct = total > 0 ? (p.approved_hours / total) * 100 : 0;
            const pendPct = total > 0 ? (p.pending_hours / total) * 100 : 0;
            const rejPct = total > 0 ? (p.rejected_hours / total) * 100 : 0;
            const { day, num } = formatYmdWeekday(p.fecha);

            return (
              <div
                key={p.fecha}
                className="flex flex-col items-center gap-1.5"
                title={`${p.fecha}: ${p.recorded_hours.toFixed(2)} h (${p.approved_hours.toFixed(2)} aprob., ${p.rejected_hours.toFixed(2)} rech.)`}
              >
                <span
                  className="text-[10px] font-semibold tabular-nums"
                  style={{ color: total > 0 ? "var(--text-2)" : "transparent" }}
                >
                  {total > 0 ? `${total.toFixed(1)}h` : "0"}
                </span>

                <div
                  className="flex h-24 w-full max-w-[34px] flex-col justify-end overflow-hidden rounded-xl p-[2px]"
                  style={{ background: "var(--surface-2)" }}
                >
                  {total > 0 ? (
                    <div
                      className="flex w-full flex-col-reverse overflow-hidden rounded-[9px]"
                      style={{ height: `${heightPct}%` }}
                    >
                      {appPct > 0 && (
                        <div style={{ height: `${appPct}%`, background: "var(--green)" }} />
                      )}
                      {pendPct > 0 && (
                        <div style={{ height: `${pendPct}%`, background: "var(--amber)" }} />
                      )}
                      {rejPct > 0 && (
                        <div style={{ height: `${rejPct}%`, background: "var(--accent)" }} />
                      )}
                    </div>
                  ) : (
                    <div className="h-1 w-full rounded-full" style={{ background: "var(--border)" }} />
                  )}
                </div>

                <div className="text-center leading-tight">
                  <div className="text-[10px] font-semibold" style={{ color: "var(--text-2)" }}>
                    {day}
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: "var(--text-3)" }}>
                    {num}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px]" style={{ color: "var(--text-3)" }}>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--green)" }} />
          Aprobado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--amber)" }} />
          Pendiente
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: "var(--accent)" }} />
          Rechazado
        </span>
      </div>
    </section>
  );
}
