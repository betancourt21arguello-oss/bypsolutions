import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCampaign } from './useCampaign';

export interface Recruit {
  id: string;
  full_name: string;
  phone_model: string;
  score_test: number | null;
  status: string;
  notes: string | null;
  recruiter_id: string | null;
  created_at: string;
}

export function useGlobalPool() {
  if (!supabase) throw new Error('Supabase not configured');
  const db = supabase;
  const { recruiterId } = useCampaign();

  const [pool, setPool] = useState<Recruit[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPool = async () => {
    setLoading(true);
    const { data } = await db
      .from('recruits')
      .select('*')
      .is('recruiter_id', null)
      .order('created_at', { ascending: false });
    setPool(data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchPool(); }, []);

  const claimRecruit = async (recruitId: string) => {
    if (!recruiterId) throw new Error('No hay campaña seleccionada');
    const { data, error } = await db
      .from('recruits')
      .update({ recruiter_id: recruiterId, status: 'new' })
      .eq('id', recruitId)
      .is('recruiter_id', null)
      .select()
      .single();
    if (error) throw error;
    await fetchPool();
    return data;
  };

  return { pool, loading, claimRecruit, refetch: fetchPool };
}
