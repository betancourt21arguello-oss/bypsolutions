import { useMemo, useState } from "react";
import { CheckCircle2, Clock3, FilePlus2, XCircle } from "lucide-react";
import type { DashboardData } from "../types";
import { formatHours, formatMonthLabel, formatUsd, formatYmd, orgLabel } from "../format";

type Filter = "all" | "minute" | "ttai" | "accepted" | "pending" | "rejected" | "manual";

interface SessionsViewProps {
  data: DashboardData;
}

export function SessionsView({ data }: SessionsViewProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const { ttai, finance, month } = data;

  const minuteSessions = data.minute.sessions || [];
  const filteredSessions = useMemo(() => {
    if (filter === "manual" || filter === "minute") return [];
    if (filter === "all" || filter === "ttai") return ttai.sessions;
    if (filter === "accepted") return ttai.sessions.filter((s) => s.status === "accepted" || String(s.status) === "approved");
    return ttai.sessions.filter((s) => s.status === filter);
  }, [ttai.sessions, filter]);
  const filteredMinuteSessions = useMemo(() => {
    if (filter === "manual" || filter === "ttai") return [];
    if (filter === "all" || filter === "minute") return minuteSessions;
    if (filter === "accepted") return minuteSessions.filter((s) => s.status === "approved");
    return minuteSessions.filter((s) => s.status === filter);
  }, [minuteSessions, filter]);

  const showManual = filter === "all" || filter === "manual";
  const manualItems = showManual ? finance.manual_items : [];

  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Todas", count: ttai.sessions.length + minuteSessions.length + finance.manual_items.length },
    { id: "minute", label: "Minute", count: minuteSessions.length },
    { id: "ttai", label: "TTAI", count: ttai.sessions.length },
    { id: "accepted", label: "Aprobadas", count: ttai.month.approved_sessions + (data.minute.month?.approved_sessions || 0) },
    { id: "pending", label: "Pendientes", count: ttai.month.pending_sessions + (data.minute.month?.pending_sessions || 0) },
    { id: "rejected", label: "Rechazadas", count: ttai.month.rejected_sessions + (data.minute.month?.rejected_sessions || 0) },
    { id: "manual", label: "Manuales", count: finance.manual_items.length },
  ];

  const isEmpty = filteredSessions.length === 0 && filteredMinuteSessions.length === 0 && manualItems.length === 0;

  return (
    <div className="rise space-y-4">
      <div>
        <h2 className="mt-0.5 text-lg font-bold" style={{ color: "var(--text)" }}>
          Sesiones de {formatMonthLabel(month)}
        </h2>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: "var(--text-3)" }}>
          Minute muestra la actividad consultada en vivo; TTAI muestra los registros sincronizados para pago. Se presentan por fuente y no se suman entre sí en esta lista.
        </p>
        {data.minute.sessions_source === "cached" && (
          <p role="status" className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Minute no respondió. Esta es la última copia guardada de las sesiones; no se usa para calcular horas ni pagos hasta volver a validar en vivo.
          </p>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
              style={
                active
                  ? {
                      background: "var(--grad)",
                      borderColor: "transparent",
                      color: "#fff",
                    }
                  : {
                      background: "var(--surface)",
                      borderColor: "var(--border)",
                      color: "var(--text-2)",
                    }
              }
            >
              {f.label}
              <span className="tabular-nums opacity-85">{f.count}</span>
            </button>
          );
        })}
      </div>

      {data.minute.sessions_truncated && filter !== "ttai" && filter !== "manual" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Minute devolvió más sesiones que las mostradas; aquí aparecen las 300 más recientes. El total de horas y sesiones del resumen sí se calcula con todas las filas recibidas.
        </p>
      )}

      {isEmpty ? (
        <section className="glass p-10 text-center">
          <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>
            Sin registros en esta vista
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--text-3)" }}>
            Prueba cambiando el filtro o seleccionando otro mes.
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {manualItems.map((m) => (
            <article key={m.key} className="glass flex items-start justify-between gap-3 p-4">
              <div className="flex min-w-0 items-start gap-3">
                <div
                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: "rgba(96,165,250,0.14)", color: "var(--blue)" }}
                >
                  <FilePlus2 className="h-[17px] w-[17px]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>
                    {m.label}
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>
                    {formatYmd(m.fecha)} · Tarifa {formatUsd(m.rate_usd)}/h
                  </p>
                  {m.nota && (
                    <p className="mt-1 text-[11px] leading-snug" style={{ color: "var(--text-3)" }}>
                      {m.nota}
                    </p>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-bold tabular-nums" style={{ color: "var(--green)" }}>
                  +{formatUsd(m.amount_usd)}
                </p>
                <p className="text-xs font-medium tabular-nums" style={{ color: "var(--text-2)" }}>
                  {formatHours(m.hours)}
                </p>
                <span className="chip blue mt-1">Manual</span>
              </div>
            </article>
          ))}

          {filteredMinuteSessions.map((s) => {
            const isAccepted = s.status === "approved";
            const isRejected = s.status === "rejected";
            const Icon = isAccepted ? CheckCircle2 : isRejected ? XCircle : Clock3;
            const color = isAccepted ? "var(--green)" : isRejected ? "var(--accent-2)" : "var(--amber)";
            return (
              <article key={`minute:${s.id}`} className="glass flex items-start justify-between gap-3 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: isAccepted ? "rgba(52,211,153,0.12)" : isRejected ? "rgba(244,63,94,0.12)" : "rgba(251,191,36,0.12)", color }}>
                    <Icon className="h-[17px] w-[17px]" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>{s.task || "Sesión Minute"}</p>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>
                      {formatYmd(s.recorded_at)}{s.workplace ? ` · ${s.workplace}` : ""}
                    </p>
                    <span className="chip blue mt-1.5">Minute · {s.videos} videos</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums" style={{ color }}>{formatHours(s.duration_seconds / 3600)}</p>
                  <span className={`chip mt-1 ${isAccepted ? "green" : isRejected ? "rose" : "amber"}`}>
                    {isAccepted ? "Aprobada" : isRejected ? "Rechazada" : "Pendiente"}
                  </span>
                </div>
              </article>
            );
          })}

          {filteredSessions.map((s) => {
            const isAccepted = s.status === "accepted";
            const isRejected = s.status === "rejected";
            const Icon = isAccepted ? CheckCircle2 : isRejected ? XCircle : Clock3;
            const iconStyle = isAccepted
              ? { background: "rgba(52,211,153,0.12)", color: "var(--green)" }
              : isRejected
              ? { background: "rgba(244,63,94,0.12)", color: "var(--accent-2)" }
              : { background: "rgba(251,191,36,0.12)", color: "var(--amber)" };
            const isCommercial = s.organization === "commercial";

            return (
              <article key={s.id} className="glass flex items-start justify-between gap-3 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={iconStyle}
                  >
                    <Icon className="h-[17px] w-[17px]" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>
                      {s.task || s.workplace || "Sesión TTAI"}
                    </p>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>
                      {formatYmd(s.recorded_date)}
                      {s.workplace && s.task ? ` · ${s.workplace}` : ""}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className={`chip ${isCommercial ? "rose" : ""}`}>
                        {orgLabel(s.organization)} · {formatUsd(s.agent_rate_usd)}/h
                      </span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p
                    className="text-sm font-bold tabular-nums"
                    style={{
                      color: isAccepted
                        ? "var(--green)"
                        : isRejected
                        ? "var(--text-3)"
                        : "var(--amber)",
                    }}
                  >
                    {isAccepted
                      ? `+${formatUsd(s.agent_amount_usd)}`
                      : isRejected
                      ? "$0.00"
                      : `~${formatUsd(s.agent_amount_usd)}`}
                  </p>
                  <p className="text-xs font-medium tabular-nums" style={{ color: "var(--text-2)" }}>
                    {formatHours(s.hours)}
                  </p>
                  <span
                    className={`chip mt-1 ${
                      isAccepted ? "green" : isRejected ? "rose" : "amber"
                    }`}
                  >
                    {isAccepted ? "Aprobada" : isRejected ? "Rechazada" : "Pendiente"}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
