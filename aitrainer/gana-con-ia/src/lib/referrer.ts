// Referral (reclutador) capture for the "Gana con IA" quiz.
//
// The recruiter shares a link with a code in the query string. The first
// matching parameter wins:
//   ?r=r003          (canonical code used by the existing recruiter links)
//   ?reclutador=r003 (plain Spanish name)
//   ?referrer=r003   (matches the Supabase column name)
//
// The value is rendered as a hidden field and persisted to the `referrer`
// column of public.leads_empresas_ia by src/lib/lead-submit.ts.

export const REFERRER_PARAMS = ["r", "reclutador", "referrer"] as const;

export type ReferrerParam = (typeof REFERRER_PARAMS)[number];

const REFERRER_MAX_LENGTH = 120;

export function readReferrer(search: string | null | undefined): string | null {
  if (!search) return null;

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    return null;
  }

  for (const key of REFERRER_PARAMS) {
    const value = params.get(key)?.trim();
    if (value) return value.slice(0, REFERRER_MAX_LENGTH);
  }

  return null;
}