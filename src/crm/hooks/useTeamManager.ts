import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCampaign } from './useCampaign';

export interface TeamAgent {
  id: string;
  recruit_id: string;
  active_hours: number;
  has_headmount: boolean;
  status: 'active' | 'at_risk' | 'inactive';
  last_upload_at: string | null;
  recruits: { full_name: string; phone_model: string; score_test: number | null };
}

type FilterTab = 'active' | 'at_risk' | 'inactive';

export function useTeamManager() {
  if (!supabase) throw new Error('Supabase not configured');
  const db = supabase;
  const { recruiterId } = useCampaign();

  const [agents, setAgents] = useState<TeamAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('active');
  const [spotsRemaining, setSpotsRemaining] = useState(0);

  const fetchTeam = async () => {
    setLoading(true);
    if (!recruiterId) { setLoading(false); return; }

    const { data } = await db
      .from('agents')
      .select('*, recruits(full_name, phone_model, score_test)')
      .eq('recruiter_id', recruiterId)
      .order('created_at', { ascending: false });

    const mapped = (data ?? []).map((a: Record<string, unknown>) => ({
      ...a,
      recruits: (a.recruits as TeamAgent['recruits']) ?? { full_name: '?', phone_model: '?', score_test: null },
    }));
    setAgents(mapped as TeamAgent[]);

    const { data: metrics } = await db.rpc('get_public_metrics');
    setSpotsRemaining(metrics?.spots_remaining ?? 0);
    setLoading(false);
  };

  useEffect(() => { fetchTeam(); }, [recruiterId]);

  const filtered = agents.filter(a => a.status === filter);

  const getUrgencyBadge = (agent: TeamAgent) => {
    if (agent.last_upload_at) {
      const daysSince = (Date.now() - new Date(agent.last_upload_at).getTime()) / (1000 * 60 * 60 * 24);
      if (daysSince > 2) return 'Llamar Inmediatamente';
    }
    return null;
  };

  const reactivateAgent = async (agentId: string) => {
    if (spotsRemaining <= 0) throw new Error('Plazas agotadas');
    const { error } = await db
      .from('agents')
      .update({ status: 'active' })
      .eq('id', agentId);
    if (error) throw error;
    await fetchTeam();
  };

  return { agents, filtered, loading, filter, setFilter, spotsRemaining, getUrgencyBadge, reactivateAgent, refetch: fetchTeam };
}
