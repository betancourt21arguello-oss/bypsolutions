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