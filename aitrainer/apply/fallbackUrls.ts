// ============================================================
// Recruiter redirect-URL fallback (local, no Supabase needed)
// ------------------------------------------------------------
// Two columns: alias | url
// Used as the LAST resort in resolveRecruiterUrl when the
// Supabase lookup / cached URL are unavailable, so the form
// still redirects correctly if Supabase is down.
//
// To add a recruiter, just append a row:
//   { alias: "juan", url: "https://..." }
// ============================================================

export interface FallbackRecruiterUrl {
  alias: string;
  url: string;
}

export const FALLBACK_RECRUITER_URLS: FallbackRecruiterUrl[] = [
  {
    alias: "francisco",
    url: "https://app.empowerlinkbpo.com/validacion.html?org=TEAM-FRANCISCO",
  },
  {
    alias: "carian",
    url: "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-CARIAN",
  },
  {
    alias: "daniela",
    url: "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA",
  },
  { alias: "doris", url: "https://app.empowerlinkbpo.com/validacion.html?org=DORIS" },
  { alias: "david", url: "https://app.empowerlinkbpo.com/validacion.html?org=DAVID" },
  { alias: "paola", url: "https://app.empowerlinkbpo.com/validacion.html?org=PAOLA" },
    { alias: "raquel", url: "https://app.empowerlinkbpo.com/validacion.html?org=RAQUEL" },
        { alias: "gledys", url: "https://app.empowerlinkbpo.com/validacion.html?org=GLEDYS" },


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
  return found ? found.url : null;
}