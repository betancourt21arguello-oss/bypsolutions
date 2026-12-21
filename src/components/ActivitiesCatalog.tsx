import { useMemo, useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  fetchMinuteSessionsMultiple,
  type MinuteSession,
} from "../lib/minuteSessions";

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
};

const DECEMBER = "2026-12";
const SESSION_EMAILS = [
  "florisanchz+sanchez@gmail.com",
  "florisanchz@gmail.com",
];

const STATUS_LABELS: Record<string, string> = {
  approved: "Aprobada",
  pending: "Pendiente",
  rejected: "Rechazada",
};

const STATUS_COLORS: Record<string, string> = {
  approved: "bg-emerald-100 text-emerald-700 border-emerald-200",
  pending: "bg-amber-100 text-amber-700 border-amber-200",
  rejected: "bg-rose-100 text-rose-700 border-rose-200",
};

export default function ActivitiesCatalog() {
  const [sessions, setSessions] = useState<MinuteSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const rows = await fetchMinuteSessionsMultiple(SESSION_EMAILS, DECEMBER);
        if (!cancelled) setSessions(rows);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Error cargando sesiones");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      const matchesQuery =
        !normalizedQuery ||
        s.task.toLowerCase().includes(normalizedQuery) ||
        s.workplace.toLowerCase().includes(normalizedQuery) ||
        s.organization.toLowerCase().includes(normalizedQuery);
      const matchesFilter =
        !activeFilter ||
        (activeFilter.startsWith("status:") &&
          s.status === activeFilter.slice("status:".length)) ||
        (activeFilter.startsWith("org:") &&
          s.organization.toLowerCase() === activeFilter.slice("org:".length));
      return matchesQuery && matchesFilter;
    });
  }, [sessions, normalizedQuery, activeFilter]);

  const groupedByOrg = useMemo(() => {
    const map = new Map<string, MinuteSession[]>();
    for (const s of filteredSessions) {
      const key = s.organization || "Sin organización";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return map;
  }, [filteredSessions]);

  const orgKeys = useMemo(
    () => Array.from(groupedByOrg.keys()).sort(),
    [groupedByOrg]
  );

  const totalMinutes = useMemo(
    () => filteredSessions.reduce((sum, s) => sum + s.duration_seconds, 0) / 60,
    [filteredSessions]
  );

  const totalHours = (totalMinutes / 60).toFixed(2);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { approved: 0, pending: 0, rejected: 0 };
    for (const s of filteredSessions) {
      if (s.status in counts) counts[s.status] += 1;
    }
    return counts;
  }, [filteredSessions]);

  const visibleOrgs = orgKeys.filter((key) => (groupedByOrg.get(key)?.length ?? 0) > 0);

  return (
    <section id="actividades" className="py-24 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <div className="text-center mb-12">
          <p className="text-xs font-bold text-amber-600 uppercase tracking-widest mb-4">
            Catálogo de Sesiones Minute
          </p>
          <h2 className="text-3xl md:text-5xl font-serif font-semibold text-[#1A202C] tracking-tight mb-5">
            Sesiones de diciembre de 2026
          </h2>
          <p className="text-slate-600 text-lg max-w-3xl mx-auto leading-8 font-light">
            Todas las sesiones grabadas de {SESSION_EMAILS.join(" y ")} para el
            mes de diciembre de 2026, sincronizadas desde Supabase.
          </p>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Cargando sesiones…</p>
          ) : error ? (
            <p className="mt-4 text-sm text-rose-600">{error}</p>
          ) : (
            <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm text-slate-500">
              <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
                {sessions.length} sesiones
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
                {totalHours} h totales
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
                {statusCounts.approved} aprobadas
              </span>
            </div>
          )}
        </div>

        <div className="sticky top-20 z-10 rounded-2xl border border-slate-200 bg-white/90 p-4 backdrop-blur mb-10">
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="relative">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Busca por tarea, lugar u organización…"
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 shadow-sm outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveFilter(null)}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                  activeFilter === null
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                Todas ({sessions.length})
              </button>
              {["approved", "pending", "rejected"].map((status) => (
                <button
                  key={status}
                  onClick={() =>
                    setActiveFilter((prev) =>
                      prev === `status:${status}` ? null : `status:${status}`
                    )
                  }
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                    activeFilter === `status:${status}`
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {STATUS_LABELS[status]} ({statusCounts[status]})
                </button>
              ))}
              {orgKeys.map((org) => (
                <button
                  key={org}
                  onClick={() =>
                    setActiveFilter((prev) =>
                      prev === `org:${org.toLowerCase()}` ? null : `org:${org.toLowerCase()}`
                    )
                  }
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                    activeFilter === `org:${org.toLowerCase()}`
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {org} ({groupedByOrg.get(org)?.length ?? 0})
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="min-h-[200px]">
          {loading ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center"
            >
              <p className="text-lg font-medium text-slate-700">
                Cargando sesiones de diciembre…
              </p>
            </motion.div>
          ) : error ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl border border-dashed border-rose-300 bg-rose-50 py-16 text-center"
            >
              <p className="text-lg font-medium text-rose-700">
                No se pudieron cargar las sesiones.
              </p>
              <p className="mt-1 text-sm text-rose-600">{error}</p>
            </motion.div>
          ) : filteredSessions.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center"
            >
              <p className="text-lg font-medium text-slate-700">
                No encontramos sesiones que coincidan.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Intenta con otra palabra o quita el filtro.
              </p>
            </motion.div>
          ) : (
            <motion.div
              variants={container}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true }}
              className="space-y-14"
            >
              {visibleOrgs.map((org) => {
                const items = groupedByOrg.get(org) ?? [];
                if (items.length === 0) return null;
                return (
                  <motion.section
                    key={org}
                    id={org.toLowerCase().replace(/\s+/g, "-")}
                    variants={item}
                  >
                    <div className="mb-5 flex items-center gap-3">
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-xl shadow-sm"
                      >
                        <span>📹</span>
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-slate-900">
                          {org}
                        </h3>
                        <p className="text-sm text-slate-500">
                          {items.length} sesión{items.length === 1 ? "" : "es"}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {items.map((s) => (
                        <motion.article
                          key={s.id}
                          variants={item}
                          className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                        >
                          <div className="mb-3 flex items-start justify-between gap-2">
                            <h4 className="text-base font-semibold text-slate-900 leading-tight">
                              {s.task || "Sesión Minute"}
                            </h4>
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${STATUS_COLORS[s.status]}`}
                            >
                              {STATUS_LABELS[s.status]}
                            </span>
                          </div>
                          {s.workplace && (
                            <p className="mt-1 text-sm text-slate-600 truncate">
                              📍 {s.workplace}
                            </p>
                          )}
                          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                            <span>
                              {((s.duration_seconds || 0) / 60).toFixed(1)} min
                            </span>
                            <span>
                              {s.videos || 0} video{s.videos !== 1 ? "s" : ""}
                            </span>
                            <span>
                              {new Date(s.recorded_at || "").toLocaleDateString(
                                "es-ES",
                                { day: "numeric", month: "short" }
                              )}
                            </span>
                          </div>
                        </motion.article>
                      ))}
                    </div>
                  </motion.section>
                );
              })}
            </motion.div>
          )}
        </div>

        <footer className="border-t border-slate-200 bg-white py-8 mt-10">
          <div className="mx-auto max-w-6xl px-6 text-center text-sm text-slate-400">
            Sesiones Minute sincronizadas desde Supabase · {DECEMBER}
          </div>
        </footer>
      </div>
    </section>
  );
}
