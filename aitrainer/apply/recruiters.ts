import type { SupabaseClient } from "@supabase/supabase-js";

export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
  alias?: string | null;
  Sup_URL?: string | null;
}

/**
 * Resolve a recruiter from the ?reclutador= URL query param.
 *
 * Uses the SECURITY DEFINER RPC `get_recruiter_by_alias` because:
 *  1. The lookup happens BEFORE the candidate logs in (anon), and RLS on the
 *     `recruiters` table only allows authenticated users to read their own row.
 *  2. The `"Sup_URL"` column is mixed-case quoted; the RPC returns it with the
 *     correct case so the client doesn't have to reference it directly.
 */
export async function getRecruiterFromQuery(
  supabase: SupabaseClient | null
): Promise<Recruiter | null> {
  if (!supabase) return null;

  const params = new URLSearchParams(window.location.search);
  const reclutador = params.get("reclutador");
  if (!reclutador) return null;

  try {
    const { data, error } = await supabase.rpc("get_recruiter_by_alias", {
      p_alias: reclutador,
    });

    if (error) return null;

    const recruiter = Array.isArray(data) ? (data[0] as Recruiter | undefined) : null;
    return recruiter ?? null;
  } catch {
    return null;
  }
}

export async function getAllRecruiters(
  supabase: SupabaseClient | null
): Promise<Recruiter[]> {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase.rpc("list_recruiters");

    if (error) return [];
    return (data as Recruiter[]) || [];
  } catch {
    return [];
  }
}