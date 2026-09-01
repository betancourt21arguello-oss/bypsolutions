import { useMemo, useRef, useState } from "react";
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

  return (
    <>
      {/* ─── Header ─── */}
      <header className="relative overflow-hidden border-b border-white/5">
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-900/10 to-transparent pointer-events-none" />
        <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16 relative z-10">
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-4 inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Catálogo de actividades
          </motion.p>
<motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-4xl font-extrabold tracking-tight sm:text-5xl"
          >
            <span className="gradient-text">¿Haces alguna</span>{" "}
            <span className="text-white">de estas actividades?</span>
          </motion.h1>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mt-6 flex flex-wrap gap-3"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-sm font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {activities.length} actividades
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3.5 py-1.5 text-sm font-medium text-violet-400">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              {categories.length} categorías
            </span>
          </motion.div>
        </div>
      </header>

      {/* Sticky search + filters */}
      <div className="sticky top-0 z-20 glass-strong border-b border-white/5">
        <div className="mx-auto max-w-6xl space-y-4 px-6 py-4">
          <div className="relative">
            <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
<input ref={inputRef} type="text" value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Busca una actividad..."
              className="w-full rounded-xl border border-slate-700/50 bg-slate-800/50 py-2.5 pl-10 pr-4 text-sm text-slate-200 placeholder-slate-500 transition-all focus:border-emerald-500/50 focus:bg-slate-800/80 focus:ring-1 focus:ring-emerald-500/30"
            />
            {query && (
              <button onClick={() => { setQuery(""); inputRef.current?.focus(); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button key={cat.key} onClick={() => setActiveCategory((p) => (p === cat.key ? null : cat.key))}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all",
                  activeCategory === cat.key
                    ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-300"
                    : "border-slate-700/40 bg-slate-800/30 text-slate-400 hover:border-slate-600/60 hover:text-slate-200"
                )}>
                <span className="mr-1.5">{cat.icon}</span>
                {cat.label} ({categoryCounts.get(cat.key)})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Catalog grid */}
      <main className="mx-auto max-w-6xl px-6 py-10">
        <AnimatePresence mode="wait">
          {filteredActivities.length === 0 ? (
            <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="glass rounded-2xl py-16 text-center">
              <p className="text-lg font-medium text-slate-300">No encontramos actividades que coincidan.</p>
              <p className="mt-1 text-sm text-slate-500">Intenta con otra palabra o quita el filtro de categoría.</p>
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
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${category.color} text-xl shadow-lg`}>
                        <span>{category.icon}</span>
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-white">{category.label}</h2>
                        <p className="text-sm text-slate-400">
                          {items.length} {items.length === 1 ? "actividad" : "actividades"}
                          {selected.size > 0 && (
                            <span className="ml-2 text-emerald-400">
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