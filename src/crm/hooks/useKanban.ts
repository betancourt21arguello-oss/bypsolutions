import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Recruit } from './useGlobalPool';
import { useCampaign } from './useCampaign';

const COLUMNS = ['new', 'in_review', 'approved', 'rejected'] as const;
export type KanbanColumn = typeof COLUMNS[number];

export interface KanbanData {
  [key: string]: Recruit[];
}

export function useKanban() {
  if (!supabase) throw new Error('Supabase not configured');
  const db = supabase;
  const { recruiterId } = useCampaign();

  const [data, setData] = useState<KanbanData>({ new: [], in_review: [], approved: [], rejected: [] });
  const [loading, setLoading] = useState(true);
  const [canApprove, setCanApprove] = useState(true);

  const fetchBoard = async () => {
    setLoading(true);
    if (!recruiterId) { setLoading(false); return; }

    const { data: recruits } = await db
      .from('recruits')
      .select('*')
      .eq('recruiter_id', recruiterId)
      .neq('status', 'rejected')
      .order('created_at', { ascending: false });

    const board: KanbanData = { new: [], in_review: [], approved: [], rejected: [] };
    (recruits ?? []).forEach((r: Recruit) => {
      if (r.status in board) board[r.status as KanbanColumn].push(r);
    });

    const { data: metrics } = await db.rpc('get_public_metrics');
    setCanApprove((metrics?.spots_remaining ?? 0) > 0);
    setData(board);
    setLoading(false);
  };

  useEffect(() => { fetchBoard(); }, [recruiterId]);

  const moveRecruit = async (id: string, status: KanbanColumn) => {
    const { error } = await db
      .from('recruits')
      .update({ status })
      .eq('id', id);
    if (error) throw error;
    await fetchBoard();
  };

  const approveRecruit = async (id: string) => {
    if (!canApprove) throw new Error('Plazas agotadas');
    if (!recruiterId) throw new Error('No hay campaña seleccionada');

    const { data: recruit } = await db.from('recruits').select('*').eq('id', id).single();
    if (!recruit) throw new Error('Candidato no encontrado');
    if (!recruit.recruiter_id || recruit.recruiter_id !== recruiterId) {
      throw new Error('No puedes aprobar un candidato del Pool General sin reclamarlo primero.');
    }

    const { error: agentError } = await db.from('agents').insert({
      recruit_id: id,
      recruiter_id: recruiterId,
      active_hours: 0,
      has_headmount: false,
      status: 'active',
    });
    if (agentError) throw agentError;

    const { error } = await db
      .from('recruits')
      .update({ status: 'approved' })
      .eq('id', id);
    if (error) throw error;
    await fetchBoard();
  };

  return { data, loading, canApprove, moveRecruit, approveRecruit, refetch: fetchBoard };
}
