import { useMemo, useState } from "react";
import { CheckCircle2, Clock3, FilePlus2, XCircle } from "lucide-react";
import type { DashboardData, MinuteSession, TtaiSession } from "../types";
import { formatHours, formatMonthLabel, formatYmd } from "../format";

type Filter = "all" | "approved" | "rejected" | "pending";
type SessionStatus = Exclude<Filter, "all">;

interface SessionsViewProps {
  data: DashboardData;
}

function normalizedStatus(value: unknown): SessionStatus {
  const status = String(value || "").trim().toLowerCase();
  if (["accepted", "approved", "aprobado", "aprobada"].includes(status)) return "approved";
  if (["rejected", "declined", "flagged", "rechazado", "rechazada"].includes(status)) return "rejected";
  return "pending";
}

function safeTitle(task: string | null | undefined, ...organizationNames: Array<string | null | undefined>): string {
  const cleanTask = String(task || "").trim();
  if (!cleanTask) return "Sesión";
  const normalizedTask = cleanTask.toLowerCase();
  if (organizationNames.some((name) => {
    const normalizedName = String(name || "").trim().toLowerCase();
    return normalizedName.length > 2 && normalizedTask.includes(normalizedName);
  })) return "Sesión";
  return cleanTask;
}

function StatusIcon({ status }: { status: SessionStatus }) {
  if (status === "approved") return <CheckCircle2 className="h-[17px] w-[17px]" />;
  if (status === "rejected") return <XCircle className="h-[17px] w-[17px]" />;
  return <Clock3 className="h-[17px] w-[17px]" />;
}

function statusColor(status: SessionStatus): string {
  if (status === "approved") return "var(--green)";
  if (status === "rejected") return "var(--accent-2)";
  return "var(--amber)";
}

function statusChip(status: SessionStatus): string {
  if (status === "approved") return "green";
  if (status === "rejected") return "rose";
  return "amber";
}

function statusLabel(status: SessionStatus): string {
  if (status === "approved") return "Aprobada";
  if (status === "rejected") return "Rechazada";
  return "Pendiente";
}

function matchesFilter(status: SessionStatus, filter: Filter): boolean {
  return filter === "all" || filter === status;
}

export function SessionsView({ data }: SessionsViewProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const { ttai, finance, month } = data;
  const minuteSessions = data.minute.sessions || [];

  const filteredMinuteSessions = useMemo(
    () => minuteSessions.filter((session) => matchesFilter(normalizedStatus(session.status), filter)),
    [minuteSessions, filter],
  );
  const filteredSessions = useMemo(
    () => ttai.sessions.filter((session) => matchesFilter(normalizedStatus(session.status), filter)),
    [ttai.sessions, filter],
  );
  const manualItems = filter === "all" ? finance.manual_items : [];

  const allSessions: (MinuteSession | TtaiSession)[] = [...minuteSessions, ...ttai.sessions];
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "all", label: "Todas", count: allSessions.length + finance.manual_items.length },
    { id: "approved", label: "Aprobadas", count: allSessions.filter((s) => normalizedStatus(s.status) === "approved").length },
    { id: "rejected", label: "Rechazadas", count: allSessions.filter((s) => normalizedStatus(s.status) === "rejected").length },
    { id: "pending", label: "Pendientes", count: allSessions.filter((s) => normalizedStatus(s.status) === "pending").length },
  ];

  const isEmpty = filteredSessions.length === 0 && filteredMinuteSessions.length === 0 && manualItems.length === 0;

  return (
    <div className="rise space-y-4">
      <div>
        <h2 className="mt-0.5 text-lg font-bold" style={{ color: "var(--text)" }}>
          Sesiones de {formatMonthLabel(month)}
        </h2>
        {data.minute.sessions_source === "cached" && (
          <p role="status" className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            No se pudo actualizar la actividad. Se muestra la última copia guardada; no se usa para calcular el cobro hasta que vuelva a validarse.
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
              style={active
                ? { background: "var(--grad)", borderColor: "transparent", color: "#fff" }
                : { background: "var(--surface)", borderColor: "var(--border)", color: "var(--text-2)" }}
            >
              {f.label}
              <span className="tabular-nums opacity-85">{f.count}</span>
            </button>
          );
        })}
      </div>

      {data.minute.sessions_truncated && filter !== "rejected" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Hay más sesiones de las que caben en esta lista; aquí aparecen las 300 más recientes.
        </p>
      )}

      {isEmpty ? (
        <section className="glass p-10 text-center">
          <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>
            Sin registros en esta vista
          </p>
          <p className="mt-1 text-xs" style={{ color: "var(--text-3)" }}>
            Prueba otro filtro o selecciona un mes distinto.
          </p>
        </section>
      ) : (
        <div className="space-y-2.5">
          {manualItems.map((item) => (
            <article key={item.key} className="glass flex items-start justify-between gap-3 p-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(96,165,250,0.14)", color: "var(--blue)" }}>
                  <FilePlus2 className="h-[17px] w-[17px]" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>Ajuste registrado</p>
                  <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>{formatYmd(item.fecha)}</p>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs font-medium tabular-nums" style={{ color: "var(--text-2)" }}>{formatHours(item.hours)}</p>
              </div>
            </article>
          ))}

          {filteredMinuteSessions.map((session) => {
            const status = normalizedStatus(session.status);
            const color = statusColor(status);
            return (
              <article key={`activity:${session.id}`} className="glass flex items-start justify-between gap-3 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: status === "approved" ? "rgba(52,211,153,0.12)" : status === "rejected" ? "rgba(244,63,94,0.12)" : "rgba(251,191,36,0.12)", color }}>
                    <StatusIcon status={status} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>{safeTitle(session.task, "workplace" in session ? session.workplace : null)}</p>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>{formatYmd(session.recorded_at)}</p>
                    <span className="chip blue mt-1.5">{session.videos} videos</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className={`chip ${statusChip(status)}`}>{statusLabel(status)}</span>
                  <p className="mt-1 text-sm font-bold tabular-nums" style={{ color }}>{formatHours(session.duration_seconds / 3600)}</p>
                </div>
              </article>
            );
          })}

          {filteredSessions.map((session) => {
            const status = normalizedStatus(session.status);
            const color = statusColor(status);
            return (
              <article key={`activity:${session.id}`} className="glass flex items-start justify-between gap-3 p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: status === "approved" ? "rgba(52,211,153,0.12)" : status === "rejected" ? "rgba(244,63,94,0.12)" : "rgba(251,191,36,0.12)", color }}>
                    <StatusIcon status={status} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>{safeTitle(session.task, session.workplace, session.organization)}</p>
                    <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>{formatYmd(session.recorded_at || session.recorded_date)}</p>
                    <span className="chip blue mt-1.5">{formatHours(session.hours)} grabadas</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className={`chip ${statusChip(status)}`}>{statusLabel(status)}</span>
                  <p className="mt-1 text-sm font-bold tabular-nums" style={{ color }}>{formatHours(session.hours)}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
