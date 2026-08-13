export interface Recruiter {
  id: string;
  full_name: string;
  email: string;
}

export async function getRecruiterFromQuery(
  supabase: { from: (table: string) => { select: (cols: string) => { or: (cond: string) => { single: () => Promise<{ data: Recruiter | null }> } } } } | null
): Promise<Recruiter | null> {
  if (!supabase) return null;

  const params = new URLSearchParams(window.location.search);
  const reclutador = params.get("reclutador");
  if (!reclutador) return null;

  try {
    const { data } = await supabase
      .from("recruiters")
      .select("id, full_name, email")
      .or(`full_name.ilike.%${reclutador}%,email.ilike.%${reclutador}%`)
      .single();

    return data;
  } catch {
    return null;
  }
}
