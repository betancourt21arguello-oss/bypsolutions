import { useMemo, useState } from "react";
import { activities, categories } from "./data/activities";

export default function App() {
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
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-indigo-600">
            Catálogo de actividades
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            ¿Haces alguna de estas actividades?
          </h1>
          <div className="mt-6 flex flex-wrap gap-4 text-sm text-slate-500">
            <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
              {activities.length} actividades
            </span>
            <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-700">
              {categories.length} categorías
            </span>
          </div>
        </div>
      </header>

      {/* Search + filters */}
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-6xl space-y-4 px-6 py-4">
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
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm text-slate-800 shadow-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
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

      {/* Catalog */}
      <main className="mx-auto max-w-6xl px-6 py-10">
        {filteredActivities.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <p className="text-lg font-medium text-slate-700">
              No encontramos actividades que coincidan.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Intenta con otra palabra o quita el filtro de categoría.
            </p>
          </div>
        ) : (
          <div className="space-y-14">
            {visibleCategories.map((category) => {
              const items = groupedByCategory.get(category.key) ?? [];
              if (items.length === 0) return null;
              return (
                <section key={category.key} id={category.key}>
                  <div className="mb-5 flex items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${category.color} text-xl shadow-sm`}
                    >
                      <span>{category.icon}</span>
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">
                        {category.label}
                      </h2>
                      <p className="text-sm text-slate-500">
                        {items.length}{" "}
                        {items.length === 1 ? "actividad" : "actividades"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((activity) => (
                      <article
                        key={activity.title}
                        className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                      >
                        <h3 className="text-base font-semibold text-slate-900">
                          {activity.title}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">
                          {activity.description}
                        </p>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto max-w-6xl px-6 text-center text-sm text-slate-400">
          Catálogo informativo de actividades y oficios.
        </div>
      </footer>
    </div>
  );
}
