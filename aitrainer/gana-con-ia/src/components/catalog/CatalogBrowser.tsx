"use client";

import { SECTORS, TOTAL_ACTIVITIES, type SectorId } from "@/lib/catalog";
import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function CatalogBrowser() {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<SectorId | "all">("all");

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return SECTORS.map((sector) => {
      if (active !== "all" && sector.id !== active) return null;
      const activities = sector.activities.filter((item) => {
        if (!q) return true;
        return (
          normalize(item.name).includes(q) ||
          normalize(item.description).includes(q) ||
          normalize(sector.name).includes(q)
        );
      });
      if (activities.length === 0) return null;
      return { ...sector, activities };
    }).filter((sector): sector is NonNullable<typeof sector> => sector !== null);
  }, [query, active]);

  const visibleCount = filtered.reduce((sum, sector) => sum + sector.activities.length, 0);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7aa3b4]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca una actividad…"
            className="w-full rounded-2xl border border-[#d7e7ee] bg-white py-3 pl-10 pr-10 text-sm outline-none ring-[#b7dff0] focus:ring-2"
          />
          {query ? (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7aa3b4] hover:text-[#1a4254]"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </label>
        <p className="text-xs text-[#5a7c8c]">
          {visibleCount} de {TOTAL_ACTIVITIES} actividades · 13 categorías
        </p>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActive("all")}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
            active === "all"
              ? "bg-[#1a4254] text-white ring-[#1a4254]"
              : "bg-white text-[#3d6d82] ring-[#d7e7ee] hover:ring-[#9fd0e2]"
          }`}
        >
          Todas
        </button>
        {SECTORS.map((sector) => (
          <button
            key={sector.id}
            type="button"
            onClick={() => setActive(sector.id === active ? "all" : sector.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
              active === sector.id
                ? "bg-[#1a4254] text-white ring-[#1a4254]"
                : "bg-white text-[#3d6d82] ring-[#d7e7ee] hover:ring-[#9fd0e2]"
            }`}
          >
            {sector.emoji} {sector.name} ({sector.activities.length})
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-6">
        {filtered.length === 0 ? (
          <p className="rounded-2xl bg-white/80 px-4 py-10 text-center text-sm text-[#5a7c8c] ring-1 ring-[#cfe6ef]">
            No encontramos actividades con ese término. Pruebe con otra palabra.
          </p>
        ) : (
          filtered.map((sector) => (
            <section key={sector.id} className="rounded-[24px] bg-white/80 p-5 ring-1 ring-[#cfe6ef]">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#eaf6fb] text-xl">
                  {sector.emoji}
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-[#14313e]">{sector.name}</h2>
                  <p className="text-xs text-[#5a7c8c]">
                    {sector.activities.length}{" "}
                    {sector.activities.length === 1 ? "actividad" : "actividades"}
                  </p>
                </div>
              </div>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {sector.activities.map((item) => (
                  <li key={item.id} className="rounded-2xl border border-[#e3eff4] bg-white px-4 py-3">
                    <p className="text-sm font-semibold text-[#1a4254]">{item.name}</p>
                    <p className="mt-1 text-xs leading-relaxed text-[#5a7c8c]">{item.description}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
