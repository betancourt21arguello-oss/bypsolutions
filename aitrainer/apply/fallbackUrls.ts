// ============================================================
// Recruiter redirect-URL fallback (local, no Supabase needed)
// ------------------------------------------------------------
// Columns: alias | tier1Url | tier2Url
//   tier1Url: EmpowerLink validacion URL (aplicación / tier 1)
//   tier2Url: Registro/minute URL (tier 2)
// Used as the LAST resort in resolveRecruiterUrl when the
// Supabase lookup / cached URL are unavailable, so the form
// still redirects correctly if Supabase is down.
//
// To add a recruiter, just append a row:
//   { alias: "juan", tier1Url: "https://...", tier2Url: "https://..." }
// ============================================================

export interface FallbackRecruiterUrl {
  alias: string;
  tier1Url: string;
  tier2Url: string;
}

export const FALLBACK_RECRUITER_URLS: FallbackRecruiterUrl[] = [
  {
    alias: "francisco",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=TEAM-FRANCISCO",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=francisco",
  },
  {
    alias: "carian",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-CARIAN",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=carian",
  },
  {
    alias: "daniela",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=daniela",
  },
  {
    alias: "doris",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=DORIS",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=doris",
  },
  {
    alias: "david",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=DAVID",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=david",
  },
  {
    alias: "paola",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=PAOLA",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=paola",
  },
  {
    alias: "raquel",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=RAQUEL",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=raquel",
  },
  {
    alias: "gledys",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=GLEDYS",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=gledys",
  },
  {
    alias: "ana",
    tier1Url: "https://app.empowerlinkbpo.com/validacion.html?org=TEAM-ANA",
    tier2Url: "https://bypsolutionsbpo.com/aitrainer/registro?reclutador=ana",
  },
];

// Default redirect URL used when no valid recruiter is detected from the URL.
export const DEFAULT_RECRUITER_URL =
  "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA";

export function getFallbackRecruiterUrl(alias: string): string | null {
  if (!alias) return null;
  const normalized = alias.trim().toLowerCase();
  const found = FALLBACK_RECRUITER_URLS.find(
    (r) => r.alias.toLowerCase() === normalized
  );
  return found ? found.tier1Url : null;
}

export function getFallbackRecruiterUrlTier2(alias: string): string | null {
  if (!alias) return null;
  const normalized = alias.trim().toLowerCase();
  const found = FALLBACK_RECRUITER_URLS.find(
    (r) => r.alias.toLowerCase() === normalized
  );
  return found ? found.tier2Url : null;
}

/** Alias del recruiter en la query actual (?reclutador=daniela). */
export function aliasFromQuery(): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("reclutador") || "";
}

/** Los orgs conocidos, para depurar desde la consola del navegador. */
export const KNOWN_ORGS = FALLBACK_RECRUITER_URLS.map((r) => ({
  alias: r.alias,
  org: extractOrg(r.tier1Url),
  tier2: extractOrg(r.tier2Url),
}));

/** Extrae y valida el `org` de una URL del portal. */
export function extractOrg(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const org = parsed.searchParams.get("org");
    if (!org) return null;
    const normalized = org.trim().toUpperCase();
    const ORG_PATTERN = /^[A-Z0-9_-]{2,64}$/;
    return ORG_PATTERN.test(normalized) ? normalized : null;
  } catch {
    return null;
  }
}
