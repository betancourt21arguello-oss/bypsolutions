import type { SupabaseClient } from "@supabase/supabase-js";

export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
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
      .select("id, full_name, email")
      .or(`full_name.eq."${reclutador}",email.eq."${reclutador}"`)
      .maybeSingle();

    if (error) return null;
    return data as Recruiter | null;
  } catch {
    return null;
  }
}
