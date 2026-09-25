// ============================================================
// Resolucion del codigo `org` de EmpowerLink para el paso 5.
//
// El portal identifica al equipo por un codigo de organizacion que viaja en
// la query: validacion.html?org=EQUIPO-DANIELA. Ese codigo es lo que hace
// que la cuenta quede atribuida al recruiter correcto, asi que resolverlo
// bien es critico: un `org` equivocado significa una solicitud mal
// atribuida en el CRM del otro lado.
//
// Cadena de prioridad (de mas fiable a menos):
//   1. Sup_URL del recruiter en Supabase  -> fuente de verdad, editable
//      por el equipo sin desplegar.
//   2. La tabla local de fallbackUrls.ts   -> red de seguridad si Supabase
//      no responde.
//   3. La URL cacheada en localStorage     -> del recruiter ya resuelto en
//      una visita anterior de este navegador.
//   4. DEFAULT_RECRUITER_URL                -> ultimo recurso.
//
// Nota: el cacheo del punto 3 lo escribe App.tsx al resolver el recruiter;
// antes de este cambio se escribia pero nunca se leia, asi que caia siempre
// al default cuando Supabase fallaba.
// ============================================================

import {
  FALLBACK_RECRUITER_URLS,
  DEFAULT_RECRUITER_URL,
  getFallbackRecruiterUrl,
} from "../fallbackUrls";

const RECRUITER_URL_STORAGE_KEY = "byp_apply_recruiter_url";

/** Los codigos que acepta el portal: letras, digitos, guion y guion bajo. */
const ORG_PATTERN = /^[A-Z0-9_-]{2,64}$/;

/**
 * Extrae y valida el `org` de una URL del portal.
 * Devuelve null si la URL no trae un org utilizable.
 */
export function extractOrg(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const org = parsed.searchParams.get("org");
    if (!org) return null;
    const normalized = org.trim().toUpperCase();
    return ORG_PATTERN.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

function readCachedUrl(): string | null {
  try {
    return localStorage.getItem(RECRUITER_URL_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Alias del recruiter en la query actual (?reclutador=daniela). */
function aliasFromQuery(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("reclutador") || "";
}

export interface OrgResolution {
  org: string;
  /** De donde salio, para diagnosing en consola. */
  source: "supabase" | "fallback" | "cache" | "default";
}

/**
 * Devuelve el `org` con el que se debe abrir el portal para esta solicitud.
 * Nunca lanza: en el peor caso devuelve el default.
 */
export function resolveEmpowerlinkOrg(supabaseUrl: string | null | undefined): OrgResolution {
  // 1. Supabase manda: si el equipo de recruiters actualizo el Sup_URL, aqui
  //    es donde llega ese cambio.
  const fromSupabase = extractOrg(supabaseUrl);
  if (fromSupabase) return { org: fromSupabase, source: "supabase" };

  // 2. Fallback local por alias.
  const fromFallback = extractOrg(getFallbackRecruiterUrl(aliasFromQuery()));
  if (fromFallback) return { org: fromFallback, source: "fallback" };

  // 3. URL cacheada de una visita anterior.
  const fromCache = extractOrg(readCachedUrl());
  if (fromCache) return { org: fromCache, source: "cache" };

  // 4. Ultimo recurso.
  return { org: extractOrg(DEFAULT_RECRUITER_URL) || "EQUIPO-DANIELA", source: "default" };
}

/**
 * URL del portal servida por nuestro proxy. Siempre same-origin, que es lo
 * que permite embeberla y, a la vez, que el bridge nos avise del alta.
 */
export function proxyUrlFor(org: string, page = "validacion.html"): string {
  return `/empowerlink/${page}?org=${encodeURIComponent(org)}`;
}

/** Los orgs conocidos, para depurar desde la consola del navegador. */
export const KNOWN_ORGS = FALLBACK_RECRUITER_URLS.map((r) => ({
  alias: r.alias,
  org: extractOrg(r.url),
}));
