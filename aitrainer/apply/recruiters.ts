import type { SupabaseClient } from "@supabase/supabase-js";

export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
  alias?: string | null;
  Sup_URL?: string | null;
}

export async function getRecruiterFromQuery(
  supabase: SupabaseClient | null
): Promise<Recruiter | null> {
  if (!supabase) return null;

  const params = new URLSearchParams(window.location.search);
  const reclutador = params.get("reclutador");
  if (!reclutador) return null;

  try {
    // Search by alias first (primary match), then fallback to full_name or email
    const { data, error } = await supabase
      .from("recruiters")
      .select("id, full_name, email, alias, Sup_URL")
      .or(`alias.eq."${reclutador}",full_name.eq."${reclutador}",email.eq."${reclutador}"`)
      .maybeSingle();

    if (error) return null;
    return data as Recruiter | null;
  } catch {
    return null;
  }
}

export async function getAllRecruiters(
  supabase: SupabaseClient | null
): Promise<Recruiter[]> {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from("recruiters")
      .select("id, full_name, email, alias, Sup_URL")
      .order("full_name");

    if (error) return [];
    return (data as Recruiter[]) || [];
  } catch {
    return [];
  }
}
