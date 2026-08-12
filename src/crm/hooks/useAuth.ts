import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface RecruiterProfile {
  id: string;
  full_name: string;
  email: string;
  team_capacity: number;
}

export function useAuth() {
  if (!supabase) throw new Error('Supabase not configured');
  const db = supabase;

  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<RecruiterProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await db.auth.getSession();
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? undefined });
        const { data } = await db
          .from('recruiters')
          .select('*')
          .eq('id', session.user.id)
          .single();
        if (data) setProfile(data as RecruiterProfile);
      }
      setLoading(false);
    };
    init();

    const { data: { subscription } } = db.auth.onAuthStateChange(async (_event: string, session: { user: { id: string; email?: string } } | null) => {
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? undefined });
        const { data } = await db
          .from('recruiters')
          .select('*')
          .eq('id', session.user.id)
          .single();
        if (data) setProfile(data as RecruiterProfile);
      } else {
        setUser(null); setProfile(null);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signUp = async (email: string, password: string, full_name: string) => {
    const { data, error } = await db.auth.signUp({ email, password });
    if (error) throw error;
    if (data.user) {
      await db.from('recruiters').insert({
        id: data.user.id,
        email,
        full_name,
      });
    }
    return data;
  };

  const signOut = async () => {
    await db.auth.signOut();
    setUser(null); setProfile(null);
  };

  return { user, profile, loading, signIn, signUp, signOut };
}
