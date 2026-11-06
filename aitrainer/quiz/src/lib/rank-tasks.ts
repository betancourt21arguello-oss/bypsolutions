import type { ActivityDef, CategoryDef } from "./activities";

/**
 * Fuente de actividades del quiz: el mismo endpoint que alimenta /rank/tasks/.
 * En producción el quiz y el rank viven en el mismo origen (bypsolutionsbpo.com),
 * por eso la ruta absoluta funciona tanto en el export estático como en local
 * (donde, si no existe el proxy, se cae al catálogo local).
 *
 * Se puede sobreescribir con NEXT_PUBLIC_RANK_TASKS_URL.
 */
export const RANK_TASKS_URL =
  process.env.NEXT_PUBLIC_RANK_TASKS_URL || "/api/rank-data?type=tasks";

/** Catálogo que usa el quiz (tareas del hogar). */
export const RANK_TASKS_SEGMENT = "residential";

interface RankTask {
  title_es?: string;
  title_en?: string;
  category_es?: string;
  category_en?: string;
  description_es?: string;
  description_en?: string;
}

interface RankCatalog {
  segment?: string;
  org_code?: string;
  tasks?: RankTask[];
}

interface RankTasksPayload {
  catalogs?: RankCatalog[];
  updated?: string;
  clip_minutes?: { min?: number; max?: number };
}

export interface RankCatalogResult {
  activities: ActivityDef[];
  categories: CategoryDef[];
  segment: string;
  updated: string | null;
  clipMinutes: { min: number; max: number } | null;
}

/** Emoji por categoría (el API no envía iconos). */
function emojiForCategory(label: string): string {
  const v = label.toLowerCase();
  if (/(outdoor|yard|exterior|jard)/.test(v)) return "🌿";
  if (/(maintenance|mantenimiento)/.test(v)) return "🔧";
  if (/(tidying|cleaning|orden|limpieza)/.test(v)) return "🧹";
  if (/(kitchen|cooking|cocina|comida)/.test(v)) return "🍳";
  if (/(vehicle|auto|carro|vehículo|vehiculo)/.test(v)) return "🚗";
  if (/(interaction|interaccion)/.test(v)) return "🤝";
  if (/(organization|organización|organizacion|storage|almacenamiento)/.test(v)) return "📦";
  if (/(pets|mascota|animal)/.test(v)) return "🐾";
  if (/(errand|mandado|compras)/.test(v)) return "🛒";
  if (/(laundry|lavander|ropa)/.test(v)) return "🧺";
  return "🎬";
}

/** ID numérico estable derivado del título (FNV-1a, positivo y apto para INTEGER). */
function stableId(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 2_000_000_000) + 1;
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Convierte la respuesta del API (catalogs[].tasks[]) en el catálogo plano que
 * consume el quiz, agrupando por `category_es` y reutilizando IDs entre cargas.
 */
export function mapRankTasks(payload: RankTasksPayload, segment = RANK_TASKS_SEGMENT): RankCatalogResult {
  const catalogs = Array.isArray(payload?.catalogs) ? payload.catalogs : [];
  const match = catalogs.find(
    (c) => normalize(String(c.segment || "")) === normalize(segment),
  );
  const chosen = match ? [match] : catalogs;

  const activities: ActivityDef[] = [];
  const categories: CategoryDef[] = [];
  const categoryKeys = new Set<string>();
  const usedIds = new Set<number>();

  for (const catalog of chosen) {
    for (const task of catalog.tasks || []) {
      const name = String(task.title_es || task.title_en || "").trim();
      if (!name) continue;

      const categoryLabel = String(task.category_es || task.category_en || "General").trim();
      const categoryKey = categoryLabel;
      if (!categoryKeys.has(categoryKey)) {
        categoryKeys.add(categoryKey);
        categories.push({
          key: categoryKey,
          label: categoryLabel,
          emoji: emojiForCategory(categoryLabel),
        });
      }

      // Hash estable sobre segmento + título en inglés (más estable entre idiomas).
      const seed = `${catalog.segment || segment}|${task.title_en || name}`;
      let id = stableId(seed);
      while (usedIds.has(id)) id = (id % 2_000_000_000) + 1;
      usedIds.add(id);

      activities.push({
        id,
        name,
        category: categoryKey,
        emoji: emojiForCategory(categoryLabel),
      });
    }
  }

  const clip = payload?.clip_minutes;
  return {
    activities,
    categories,
    segment,
    updated: payload?.updated ?? null,
    clipMinutes:
      clip && typeof clip.min === "number" && typeof clip.max === "number"
        ? { min: clip.min, max: clip.max }
        : null,
  };
}

/** Descarga el catálogo de tareas disponibles desde el API del rank. */
export async function fetchRankActivities(
  segment = RANK_TASKS_SEGMENT,
  timeoutMs = 12000,
): Promise<RankCatalogResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(RANK_TASKS_URL, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    // El proxy responde { ok, type, data: { catalogs } }; TTAI directo respondería { catalogs }.
    const payload: RankTasksPayload =
      json && typeof json === "object" && "data" in json ? json.data : json;
    const result = mapRankTasks(payload ?? {}, segment);
    if (!result.activities.length) throw new Error("catálogo vacío");
    return result;
  } finally {
    clearTimeout(timer);
  }
}
