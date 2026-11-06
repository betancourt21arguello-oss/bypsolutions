import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = SUPABASE_URL && SUPABASE_ANON
  ? createClient(SUPABASE_URL, SUPABASE_ANON)
  : null;

export async function fetchTestimonials() {
  try {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('testimonials')
      .select('*')
      .eq('is_featured', true)
      .order('display_order', { ascending: true });

    if (error || !data || data.length === 0) return [];
    return data;
  } catch {
    return [];
  }
}

export interface MatchedCandidate {
  id: string;
  full_name: string;
  role_type: string;
  photo_url?: string;
  availability_status?: string;
  skills?: string[];
  tags?: string[];
  summary?: string;
  [key: string]: unknown;
}

/**
 * Match available candidates against the lead's needs (recommended department(s)
 * and role). We pull available candidates and score them client-side so the
 * matching logic stays resilient to schema/term variations.
 */
export async function fetchMatchedCandidates(needs: string[]): Promise<MatchedCandidate[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from('candidates')
      .select('*')
      .eq('availability_status', 'available')
      .limit(30);
    if (error || !data || data.length === 0) return [];

    const terms = needs.map((n) => n.toLowerCase()).filter(Boolean);
    if (terms.length === 0) return (data as MatchedCandidate[]).slice(0, 3);

    const scored = (data as MatchedCandidate[]).map((c) => {
      const hay = [c.role_type, c.summary, ...(c.skills ?? []), ...(c.tags ?? [])]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return { c, ok: terms.some((t) => hay.includes(t)) };
    });

    const matched = scored.filter((s) => s.ok).map((s) => s.c);
    return matched.length ? matched.slice(0, 3) : [];
  } catch {
    return [];
  }
}

export async function fetchMatchingCandidates(q7Index: number) {
  const terms = ['VA', 'CRM', 'Video', 'Make'];
  const term = terms[q7Index] ?? 'VA';

  try {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('candidates')
      .select('*')
      .eq('availability_status', 'available')
      .or(`role_type.ilike.%${term}%,tags.cs.{"${term}"}`)
      .limit(2);

    if (!error && data && data.length > 0) return data;

    const { data: fb } = await supabase
      .from('candidates')
      .select('*')
      .eq('availability_status', 'available')
      .limit(2);

    return fb ?? [];
  } catch {
    return [];
  }
}