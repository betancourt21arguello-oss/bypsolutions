import type { SupabaseClient } from "@supabase/supabase-js";

export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
  alias?: string | null;
  Sup_URL?: string | null;
}

export interface Recruit {
  id: string;
  full_name: string;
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

/**
 * Resolve a recruit (referrer) from the ?referido= URL query param.
 *
 * The param is a `recruits.id` UUID. Uses the SECURITY DEFINER RPC
 * `get_recruit_by_id` to read `id, full_name` as anon (RLS on `recruits`
 * would otherwise block anonymous reads).
 */
export async function getReferrerFromQuery(
  supabase: SupabaseClient | null
): Promise<Recruit | null> {
  if (!supabase) return null;

  const params = new URLSearchParams(window.location.search);
  const referido = params.get("referido");
  if (!referido) return null;

  const uuid = referido.match(
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/
  );
  if (!uuid) return null;

  try {
    const { data, error } = await supabase.rpc("get_recruit_by_id", {
      p_id: referido,
    });

    if (error) return null;

    const recruit = Array.isArray(data) ? (data[0] as Recruit | undefined) : null;
    return recruit ?? null;
  } catch {
    return null;
  }
}

/**
 * Interactive autocomplete for the "Referido Por" field. Searches `recruits`
 * by `full_name` via the SECURITY DEFINER RPC `search_recruits` (anon-safe).
 */
export async function searchRecruits(
  supabase: SupabaseClient | null,
  query: string
): Promise<Recruit[]> {
  if (!supabase || !query.trim()) return [];

  try {
    const { data, error } = await supabase.rpc("search_recruits", {
      p_query: query.trim(),
    });

    if (error) return [];
    return (data as Recruit[]) || [];
  } catch {
    return [];
  }
}