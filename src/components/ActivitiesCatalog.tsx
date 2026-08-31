import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { activities, categories } from "../data/activities";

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

export default function ActivitiesCatalog() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredActivities = useMemo(() => {
    return activities.filter((activity) => {
      const matchesCategory =
        !activeCategory || activity.category === activeCategory;
      const matchesQuery =
        !normalizedQuery ||
        activity.title.toLowerCase().includes(normalizedQuery) ||
        activity.description.toLowerCase().includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [activeCategory, normalizedQuery]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, typeof activities>();
    for (const category of categories) {
      map.set(category.key, []);
    }
    for (const activity of filteredActivities) {
      map.get(activity.category)?.push(activity);
    }
    return map;
  }, [filteredActivities]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const category of categories) {
      counts.set(
        category.key,
        activities.filter((a) => a.category === category.key).length,
      );
    }
    return counts;
  }, []);

  const visibleCategories = categories.filter(
    (category) => (groupedByCategory.get(category.key)?.length ?? 0) > 0,
  );

  return (
    <section id="actividades" className="py-24 bg-white">
      <div className="mx-auto max-w-6xl px-6">
        <div className="text-center mb-12">
          <p className="text-xs font-bold text-amber-600 uppercase tracking-widest mb-4">
            Catálogo de Actividades
          </p>
          <h2 className="text-3xl md:text-5xl font-serif font-semibold text-[#1A202C] tracking-tight mb-5">
            ¿Haces alguna de estas actividades?
          </h2>
          <p className="text-slate-600 text-lg max-w-3xl mx-auto leading-8 font-light">
            Reunimos, en un solo lugar, todas las actividades y oficios que nos
            interesan. Si tu trabajo del día a día se parece a alguna de las
            tareas descritas a continuación —sin importar el sector— es una
            actividad que nos interesa conocer.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-4 text-sm text-slate-500">
            <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
              {activities.length} actividades
            </span>
            <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
              {categories.length} categorías
            </span>
          </div>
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
                placeholder="Busca una actividad, por ejemplo: pintura, cocina, limpieza, cerámica..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 shadow-sm outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveCategory(null)}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                  activeCategory === null
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                Todas ({activities.length})
              </button>
              {categories.map((category) => (
                <button
                  key={category.key}
                  onClick={() =>
                    setActiveCategory((prev) =>
                      prev === category.key ? null : category.key,
                    )
                  }
                  className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                    activeCategory === category.key
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <span className="mr-1.5">{category.icon}</span>
                  {category.label} ({categoryCounts.get(category.key)})
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="min-h-[200px]">
          {filteredActivities.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center"
            >
              <p className="text-lg font-medium text-slate-700">
                No encontramos actividades que coincidan.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Intenta con otra palabra o quita el filtro de categoría.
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
              {visibleCategories.map((category) => {
                const items = groupedByCategory.get(category.key) ?? [];
                if (items.length === 0) return null;
                return (
                  <motion.section
                    key={category.key}
                    id={category.key}
                    variants={item}
                  >
                    <div className="mb-5 flex items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${category.color} text-xl shadow-sm`}
                      >
                        <span>{category.icon}</span>
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-slate-900">
                          {category.label}
                        </h3>
                        <p className="text-sm text-slate-500">
                          {items.length}{" "}
                          {items.length === 1 ? "actividad" : "actividades"}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {items.map((activity) => (
                        <motion.article
                          key={activity.title}
                          variants={item}
                          className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                        >
                          <h4 className="text-base font-semibold text-slate-900">
                            {activity.title}
                          </h4>
                          <p className="mt-2 text-sm leading-relaxed text-slate-600">
                            {activity.description}
                          </p>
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
            Catálogo informativo de actividades y oficios.
          </div>
        </footer>
      </div>
    </section>
  );
}
