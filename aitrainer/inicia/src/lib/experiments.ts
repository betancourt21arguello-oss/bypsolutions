/**
 * Asignación de experimentos A/B para el quiz.
 *
 * Variantes soportadas por query param:
 *   ?hours=120|160
 *   ?proof=required|optional
 *   ?exp=hours:160,proof:optional   (atajo combinado)
 *
 * La asignación se guarda en localStorage para que la variante no cambie si el
 * usuario recarga sin query params.
 */

export interface ExperimentAssignment {
  name: string;
  variant: string;
}

export const DEFAULT_EXPERIMENTS: ExperimentAssignment[] = [
  { name: "hours", variant: "120" },
  { name: "proof", variant: "required" },
];

const STORAGE_KEY = "minute-data-experiments-v1";

function normalizeHours(value: string | null): "120" | "160" | null {
  if (value === "120" || value === "160") return value;
  return null;
}

function normalizeProof(value: string | null): "required" | "optional" | null {
  if (value === "required" || value === "optional") return value;
  return null;
}

function readStored(): ExperimentAssignment[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExperimentAssignment =>
        !!item &&
        typeof item.name === "string" &&
        typeof item.variant === "string" &&
        (item.name === "hours" || item.name === "proof"),
    );
  } catch {
    return [];
  }
}

function save(items: ExperimentAssignment[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

/** Resuelve la asignación desde la URL, fusionada con la guardada y los defaults. */
export function resolveExperiments(search: string): ExperimentAssignment[] {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    params = new URLSearchParams();
  }

  const fromExp = new Map<string, string>();
  const exp = params.get("exp");
  if (exp) {
    for (const part of exp.split(",")) {
      const [name, variant] = part.split(":");
      if (!name || !variant) continue;
      const key = name.trim().toLowerCase();
      if (key === "hours" || key === "proof") {
        fromExp.set(key, variant.trim().toLowerCase());
      }
    }
  }

  const hours =
    normalizeHours(fromExp.get("hours") ?? null) ??
    normalizeHours(params.get("hours")) ??
    null;
  const proof =
    normalizeProof(fromExp.get("proof") ?? null) ??
    normalizeProof(params.get("proof")) ??
    null;

  const stored = readStored();
  const storedMap = new Map(stored.map((item) => [item.name, item.variant]));

  const resolved: ExperimentAssignment[] = [
    {
      name: "hours",
      variant: hours ?? normalizeHours(storedMap.get("hours") ?? null) ?? "120",
    },
    {
      name: "proof",
      variant: proof ?? normalizeProof(storedMap.get("proof") ?? null) ?? "required",
    },
  ];

  save(resolved);
  return resolved;
}

export function experimentVariant(
  experiments: ExperimentAssignment[],
  name: string,
): string | null {
  return experiments.find((item) => item.name === name)?.variant ?? null;
}
