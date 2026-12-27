import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { supabase } from "../lib/supabaseClient";

export interface CheckinRow {
  id: string;
  fecha: string;
  email_norm: string;
  podio_agent: string | null;
  login_at: string;
  logout_at: string | null;
  projected_hours: number;
  actual_hours: number | null;
  note: string | null;
  status: "active" | "closed";
  updated_at: string;
}

type FilterMode = "all" | "active" | "closed" | "stale";

function veTodayYmd(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Caracas",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatTimeVe(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-VE", {
      timeZone: "America/Caracas",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

function isStaleShift(row: CheckinRow): boolean {
  if (row.status !== "active" || !row.login_at) return false;
  const elapsedHours = (Date.now() - Date.parse(row.login_at)) / 3600000;
  return Number.isFinite(elapsedHours) && elapsedHours > 12;
}

export function SupervisorCheckins({
  teamNames,
}: {
  /** Optional list of canonical agent names assigned to this supervisor */
  teamNames?: string[];
}) {
  const [fecha, setFecha] = useState<string>(() => veTodayYmd());
  const [rows, setRows] = useState<CheckinRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: sbErr } = await supabase
        .from("app_daily_checkins")
        .select("*")
        .eq("fecha", fecha)
        .order("login_at", { ascending: false });
      if (sbErr) throw sbErr;
      setRows((data || []) as CheckinRow[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los registros.");
    } finally {
      setLoading(false);
    }
  }, [fecha]);

  useEffect(() => {
    void load();
  }, [load]);

  const scopedRows = useMemo(() => {
    if (!teamNames || teamNames.length === 0) return rows;
    const allowed = new Set(teamNames.map((n) => n.trim().toLowerCase()));
    return rows.filter((r) => r.podio_agent && allowed.has(r.podio_agent.trim().toLowerCase()));
  }, [rows, teamNames]);

  const stats = useMemo(() => {
    const active = scopedRows.filter((r) => r.status === "active").length;
    const closed = scopedRows.filter((r) => r.status === "closed").length;
    const stale = scopedRows.filter(isStaleShift).length;
    const projected = scopedRows.reduce((s, r) => s + (Number(r.projected_hours) || 0), 0);
    const actual = scopedRows.reduce((s, r) => s + (Number(r.actual_hours) || 0), 0);
    return { total: scopedRows.length, active, closed, stale, projected, actual };
  }, [scopedRows]);

  const visibleRows = useMemo(() => {
    if (filter === "active") return scopedRows.filter((r) => r.status === "active");
    if (filter === "closed") return scopedRows.filter((r) => r.status === "closed");
    if (filter === "stale") return scopedRows.filter(isStaleShift);
    return scopedRows;
  }, [scopedRows, filter]);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Asistencia diaria (aiTrainer App)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Login, proyección de horas y cierre EoD en tiempo real.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refrescar
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Conectados</p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/40">
          <p className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">En turno</p>
          <p className="mt-1 text-xl font-bold text-emerald-800 dark:text-emerald-200">{stats.active}</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/50 dark:bg-blue-950/40">
          <p className="text-[11px] font-semibold uppercase text-blue-700 dark:text-blue-300">Cerraron EoD</p>
          <p className="mt-1 text-xl font-bold text-blue-800 dark:text-blue-200">{stats.closed}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
          <p className="text-[11px] font-semibold uppercase text-slate-500">Real / Proyectado</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
            {stats.actual.toFixed(1)}h / {stats.projected.toFixed(1)}h
          </p>
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ["all", `Todos (${stats.total})`],
            ["active", `En turno (${stats.active})`],
            ["closed", `Cerrados (${stats.closed})`],
            ["stale", `Alerta >12h (${stats.stale})`],
          ] as Array<[FilterMode, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              filter === key
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Tabla */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="py-2 pr-3 font-semibold">Agente</th>
              <th className="py-2 pr-3 font-semibold">Estado</th>
              <th className="py-2 pr-3 font-semibold">Login</th>
              <th className="py-2 pr-3 font-semibold">Logout</th>
              <th className="py-2 pr-3 font-semibold">Proyectado</th>
              <th className="py-2 pr-3 font-semibold">Real</th>
              <th className="py-2 pr-3 font-semibold">Cumplimiento</th>
              <th className="py-2 font-semibold">Nota</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-6 text-center text-slate-400">
                  {loading ? "Cargando..." : "Sin registros para esta fecha."}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => {
                const proj = Number(row.projected_hours) || 0;
                const real = row.actual_hours != null ? Number(row.actual_hours) : null;
                const pct = proj > 0 && real != null ? Math.round((real / proj) * 100) : null;
                const stale = isStaleShift(row);
                return (
                  <tr
                    key={row.id}
                    className="border-b border-slate-100 last:border-0 dark:border-slate-800/70"
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      <div>{row.podio_agent || row.email_norm}</div>
                      {row.podio_agent && (
                        <div className="text-[11px] font-normal text-slate-400">{row.email_norm}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {stale ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <AlertTriangle className="h-3 w-3" /> &gt;12h sin EoD
                        </span>
                      ) : row.status === "active" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <Clock className="h-3 w-3" /> En turno
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                          <CheckCircle2 className="h-3 w-3" /> Cerrado
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{formatTimeVe(row.login_at)}</td>
                    <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300">{formatTimeVe(row.logout_at)}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                      {proj.toFixed(1)}h
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                      {real != null ? `${real.toFixed(1)}h` : "—"}
                    </td>
                    <td className="py-2.5 pr-3">
                      {pct != null ? (
                        <span className="font-semibold text-slate-900 dark:text-white">{pct}%</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="max-w-[180px] truncate py-2.5 text-slate-500 dark:text-slate-400" title={row.note || ""}>
                      {row.note || "—"}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
