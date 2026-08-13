import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useCampaign } from './useCampaign';

export interface PublicMetrics {
  rejected_candidates: number;
  inactive_agents: number;
  active_agents: number;
  at_risk_agents: number;
  total_recruits: number;
  total_spots: number;
  spots_remaining: number;
}

export interface RecruiterMetrics {
  active_count: number;
  at_risk_count: number;
  inactive_count: number;
  total_active_hours: number;
  capacity_used: number;
  capacity_total: number;
  base_income: number;
  bonus_income: number;
  extra_income: number;
  total_income: number;
}

export function useDashboard() {
  if (!supabase) throw new Error('Supabase not configured');
  const db = supabase;
  const { recruiterId } = useCampaign();

  const [publicMetrics, setPublicMetrics] = useState<PublicMetrics | null>(null);
  const [myMetrics, setMyMetrics] = useState<RecruiterMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchMetrics = async () => {
    setLoading(true);
    const { data: metrics } = await db.rpc('get_public_metrics');
    if (metrics) setPublicMetrics(metrics as PublicMetrics);

    if (recruiterId) {
      const { data: agents } = await db
        .from('agents')
        .select('*')
        .eq('recruiter_id', recruiterId);

      const active = agents?.filter((a: { status: string }) => a.status === 'active') ?? [];
      const atRisk = agents?.filter((a: { status: string }) => a.status === 'at_risk') ?? [];
      const inactive = agents?.filter((a: { status: string }) => a.status === 'inactive') ?? [];
      const totalHours = active.reduce((s, a) => s + Number(a.active_hours || 0), 0);

      const bonusAgents = active.filter((a: { active_hours: number }) => a.active_hours >= 100);
      const baseIncome = 200;
      const bonusIncome = bonusAgents.length * 15;

      const expectedBaseHours = active.length * 100;
      const extraHours = Math.max(0, totalHours - expectedBaseHours);
      const extraIncome = extraHours * 0.15;

      const totalIncome = baseIncome + bonusIncome + extraIncome;

      const { data: profile } = await db.from('recruiters').select('team_capacity').eq('id', recruiterId).single();

      setMyMetrics({
        active_count: active.length,
        at_risk_count: atRisk.length,
        inactive_count: inactive.length,
        total_active_hours: totalHours,
        capacity_used: active.length + atRisk.length,
        capacity_total: profile?.team_capacity ?? 20,
        base_income: baseIncome,
        bonus_income: bonusIncome,
        extra_income: extraIncome,
        total_income: totalIncome,
      });
    }
    setLoading(false);
  };

  useEffect(() => { fetchMetrics(); }, [recruiterId]);

  return { publicMetrics, myMetrics, loading, refetch: fetchMetrics };
}
