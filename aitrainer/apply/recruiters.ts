import type { SupabaseClient } from "@supabase/supabase-js";

export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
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
    const { data, error } = await supabase
      .from("recruiters")
      .select("id, full_name, email, Sup_URL")
      .or(`full_name.eq."${reclutador}",email.eq."${reclutador}"`)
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
      .select("id, full_name, email, Sup_URL")
      .order("full_name");

    if (error) return [];
    return (data as Recruiter[]) || [];
  } catch {
    return [];
  }
}
