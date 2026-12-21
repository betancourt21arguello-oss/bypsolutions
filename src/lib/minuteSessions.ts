import { supabase, isSupabaseConfigured } from './supabase';

export interface MinuteSession {
  id: string;
  recorded_at: string | null;
  recorded_date: string | null;
  task: string;
  workplace: string;
  organization: string;
  duration_seconds: number;
  videos: number;
  status: 'approved' | 'pending' | 'rejected';
  synced_at: string | null;
}

export async function fetchMinuteSessions(
  email: string,
  month: string
): Promise<MinuteSession[]> {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase.rpc('minute_app_sessions_read', {
      p_email: email,
      p_month: month,
    });
    if (error || !data) return [];
    return (data as MinuteSession[]).map((row) => ({
      id: String(row.id || ''),
      recorded_at: row.recorded_at || null,
      recorded_date: row.recorded_date || null,
      task: String(row.task || 'Sesión Minute'),
      workplace: String(row.workplace || row.organization || ''),
      organization: String(row.organization || ''),
      duration_seconds: Math.max(0, Number(row.duration_seconds) || 0),
      videos: Math.max(0, Number(row.videos) || 0),
      status: ['approved', 'pending', 'rejected'].includes(row.status)
        ? (row.status as 'approved' | 'pending' | 'rejected')
        : 'pending',
      synced_at: row.synced_at || null,
    }));
  } catch {
    return [];
  }
}

export async function fetchMinuteSessionsMultiple(
  emails: string[],
  month: string
): Promise<MinuteSession[]> {
  const results = await Promise.all(
    emails.map((email) => fetchMinuteSessions(email, month))
  );
  return results.flat();
}
