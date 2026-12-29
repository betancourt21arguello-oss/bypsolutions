/**
 * Atribución de campañas (Meta Ads / UTM) para los leads del quiz.
 *
 * El quiz es un export estático: la landing y el quiz comparten el mismo
 * documento, así que la atribución se lee de `window.location.search` y se
 * persiste en localStorage para conservarla al navegar o recargar.
 */

export interface Attribution {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  fbclid: string | null;
  fbc: string | null;
  fbp: string | null;
  referrer: string | null;
  landing_url: string | null;
  captured_at: string;
}

const STORAGE_KEY = "minute-data-attribution-v1";
const MAX_LEN = 512;

function clean(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, MAX_LEN) : null;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie.match(
      new RegExp(`(?:^|;\\s*)${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}=([^;]*)`),
    );
    return match ? clean(decodeURIComponent(match[1])) : null;
  } catch {
    return null;
  }
}

function isAttribution(value: unknown): value is Attribution {
  return !!value && typeof value === "object" && "captured_at" in (value as object);
}

export function loadAttribution(): Attribution | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isAttribution(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveAttribution(value: Attribution): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/** Combina dos atribuciones: los campos no nulos de `patch` tienen prioridad. */
export function mergeAttribution(
  base: Attribution | null,
  patch: Attribution | null,
): Attribution | null {
  if (!base) return patch;
  if (!patch) return base;
  const out: Attribution = { ...base };
  for (const key of Object.keys(patch) as Array<keyof Attribution>) {
    if (key === "captured_at") continue;
    const value = patch[key];
    if (value !== null && value !== undefined && value !== "") {
      out[key] = value as never;
    }
  }
  return out;
}

/**
 * Lee UTM/fbclid/fbc/fbp de la URL y las cookies, y las fusiona con lo ya
 * guardado. Devuelve la atribución efectiva y la persiste.
 */
export function captureAttribution(search: string, referrer: string): Attribution | null {
  if (typeof window === "undefined") return null;

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    params = new URLSearchParams();
  }

  const get = (key: string) => clean(params.get(key));
  const existing = loadAttribution();

  const fbclid = get("fbclid") ?? existing?.fbclid ?? null;
  const fbcCookie = readCookie("_fbc");
  const fbpCookie = readCookie("_fbp");

  const patch: Attribution = {
    utm_source: get("utm_source"),
    utm_medium: get("utm_medium"),
    utm_campaign: get("utm_campaign"),
    utm_content: get("utm_content"),
    utm_term: get("utm_term"),
    fbclid,
    fbc:
      fbcCookie ??
      existing?.fbc ??
      (fbclid ? `fb.1.${Date.now()}.${fbclid}` : null),
    fbp: fbpCookie ?? existing?.fbp ?? null,
    referrer: clean(referrer) ?? existing?.referrer ?? null,
    landing_url: clean(window.location.href) ?? existing?.landing_url ?? null,
    captured_at: existing?.captured_at ?? new Date().toISOString(),
  };

  const merged = mergeAttribution(existing, patch);
  if (merged) saveAttribution(merged);
  return merged;
}
