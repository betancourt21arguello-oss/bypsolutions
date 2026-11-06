import { useCallback, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { activities, categories } from "../data/activities";
import { cn } from "../utils/cn";
import { ActivityCard } from "./ActivityCard";

type Props = {
  selected: Set<string>;
  onToggle: (title: string) => void;
};

export function ActivityGrid({ selected, onToggle }: Props) {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const nq = query.trim().toLowerCase();

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      const mc = !activeCategory || a.category === activeCategory;
      const mq = !nq || a.title.toLowerCase().includes(nq) || a.description.toLowerCase().includes(nq);
      return mc && mq;
    });
  }, [activeCategory, nq]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, typeof activities>();
    for (const c of categories) map.set(c.key, []);
    for (const a of filteredActivities) map.get(a.category)?.push(a);
    return map;
  }, [filteredActivities]);

  const categoryCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of categories) m.set(c.key, activities.filter((a) => a.category === c.key).length);
    return m;
  }, []);

  const visibleCategories = categories.filter((c) => (groupedByCategory.get(c.key)?.length ?? 0) > 0);

  const toggleFilters = useCallback(() => setFiltersOpen((o) => !o), []);

  return (
    <>
      {/* ─── Header ─── */}
      <header className="relative overflow-hidden border-b border-sky-100 bg-gradient-to-b from-sky-50 to-white">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sky-100/70 via-white to-blue-50/80" />
        <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16 relative z-10">
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/80 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-sky-600 shadow-sm"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
            Catálogo de actividades
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-4xl font-extrabold tracking-tight sm:text-5xl text-slate-800"
          >
            <span className="gradient-text">¿Haces alguna</span>{" "}
                        <span>de estas actividades?</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mt-4 max-w-2xl text-slate-500"
          >
            Para continuar, selecciona al menos dos de las actividades que se hacen en tu empresa.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mt-6 flex flex-wrap gap-3"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-100/70 px-3.5 py-1.5 text-sm font-medium text-sky-700">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              {activities.length} actividades
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-300 bg-blue-100/70 px-3.5 py-1.5 text-sm font-medium text-blue-700">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              {categories.length} categorías
            </span>
          </motion.div>
        </div>
      </header>
86: {/* ─── Sticky search + filters (collapsible on mobile) ─── */}
            <motion.div
        className="sticky top-0 z-20 border-b border-sky-100 bg-white/90 shadow-sm backdrop-blur-xl"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6 sm:py-4">
          {/* Row 1: search + mobile toggle (always visible, single compact row) */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400"
                viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input ref={inputRef} type="text" value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Busca una actividad..."
                className="w-full rounded-xl border border-sky-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-700 placeholder-sky-300 shadow-sm transition-all focus:border-sky-400 focus:bg-white focus:ring-1 focus:ring-sky-300"
              />
              {query && (
                <button onClick={() => { setQuery(""); inputRef.current?.focus(); }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sky-300 hover:text-sky-500 transition-colors">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            {/* Mobile-only toggle (hidden on desktop) */}
            <button
              onClick={toggleFilters}
              aria-expanded={filtersOpen}
              aria-label={filtersOpen ? "Ocultar categorías" : "Mostrar categorías"}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-sm font-medium text-sky-600 shadow-sm transition-all hover:bg-sky-50 md:hidden"
            >
              <svg className={cn("h-4 w-4 transition-transform duration-300", filtersOpen && "rotate-180")}
                viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
              <span className="hidden min-[420px]:inline">Categorías</span>
            </button>
          </div>

          {/* Row 2: category pills — collapsed on mobile unless open; always visible on md+ */}
          <div className={cn(
            "transition-all duration-300 ease-out",
            "pt-3",
            filtersOpen
              ? "block max-h-96 opacity-100"
              : "hidden md:max-h-0 md:opacity-0 md:pt-0"
          )}>
                                    <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button key={cat.key} onClick={() => setActiveCategory((p) => (p === cat.key ? null : cat.key))}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all",
                    activeCategory === cat.key
                      ? "border-sky-500 bg-sky-500 text-white shadow-sm"
                      : "border-sky-200 bg-white text-slate-600 hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700"
                  )}>
                  <span className="mr-1.5">{cat.icon}</span>
                  {cat.label} ({categoryCounts.get(cat.key)})
                </button>
              ))}
                        </div>
          </div>
        </div>
      </motion.div>
{/* ─── Catalog grid ─── */}
      <main className="mx-auto max-w-6xl px-6 py-10">
        <AnimatePresence mode="wait">
          {filteredActivities.length === 0 ? (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="glass rounded-2xl py-16 text-center">
              <p className="text-lg font-medium text-slate-600">No encontramos actividades que coincidan.</p>
              <p className="mt-1 text-sm text-slate-400">Intenta con otra palabra o quita el filtro de categoría.</p>
            </motion.div>
          ) : (
            <motion.div key="grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-14">
              {visibleCategories.map((category) => {
                const items = groupedByCategory.get(category.key) ?? [];
                if (items.length === 0) return null;
                return (
                  <section key={category.key}>
                    <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, margin: "-40px" }} className="mb-5 flex items-center gap-3">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${category.color} text-xl shadow-md ring-1 ring-white/60`}>
                        <span>{category.icon}</span>
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-slate-800">{category.label}</h2>
                        <p className="text-sm text-slate-500">
                          {items.length} {items.length === 1 ? "actividad" : "actividades"}
                          {selected.size > 0 && (
                            <span className="ml-2 text-sky-600">
                              · {items.filter((a) => selected.has(a.title)).length} seleccionadas
                            </span>
                          )}
                        </p>
                      </div>
                    </motion.div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {items.map((activity, i) => (
                        <motion.div key={activity.title}
                          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, margin: "-30px" }} transition={{ delay: i * 0.03 }}>
                          <ActivityCard title={activity.title} description={activity.description}
                            selected={selected.has(activity.title)} onToggle={() => onToggle(activity.title)} />
                        </motion.div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </>
  );
}