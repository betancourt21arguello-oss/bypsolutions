import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '../lib/supabase';

export interface AuthContextValue {
  user: { id: string; email?: string } | null;
  recruiterId: string | null;
  campaignName: string | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUp: (full_name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  saveContract: (signatureUrl: string, ipAddress?: string) => Promise<{ ok: boolean; error?: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_EMAIL = 'demo@byp.com';
const DEMO_PASSWORD = 'demo';
const DEMO_RECRUITER_ID = '00000000-0000-0000-0000-000000000001';
const DEMO_CAMPAIGN_NAME = 'Demo Reclutador';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [recruiterId, setRecruiterId] = useState<string | null>(null);
  const [campaignName, setCampaignName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRecruiterProfile = async (authUserId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('recruiters')
      .select('id, full_name')
      .eq('id', authUserId)
      .maybeSingle();

    if (data) {
      setRecruiterId(data.id);
      setCampaignName(data.full_name);
      return data;
    }
    return null;
  };

  useEffect(() => {
    let mounted = true;

    const initSession = async () => {
      setLoading(true);
      setError(null);

      if (!supabase) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      if (error) {
        console.error('Error getting session:', error);
      }

      const session = data.session;
      if (!mounted) return;

      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? undefined });
        await loadRecruiterProfile(session.user.id);
      }

      setLoading(false);
    };

    initSession();

    const { data: listener } = supabase?.auth?.onAuthStateChange(
      async (_event, session) => {
        if (!mounted) return;
        setError(null);

        if (session?.user) {
          setUser({ id: session.user.id, email: session.user.email ?? undefined });
          await loadRecruiterProfile(session.user.id);
        } else {
          setUser(null);
          setRecruiterId(null);
          setCampaignName(null);
        }
        setLoading(false);
      }
    );

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    setLoading(true);
    setError(null);

    if (email === DEMO_EMAIL && password === DEMO_PASSWORD) {
      const mockUser = { id: DEMO_RECRUITER_ID, email: DEMO_EMAIL };
      setUser(mockUser);
      setRecruiterId(DEMO_RECRUITER_ID);
      setCampaignName(DEMO_CAMPAIGN_NAME);
      setLoading(false);
      return { ok: true };
    }

    if (!supabase) {
      const errMsg = 'Supabase no está configurado.';
      setError(errMsg);
      setLoading(false);
      return { ok: false, error: errMsg };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      const msg = error?.message || 'Credenciales inválidas.';
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }

    setUser({ id: data.user.id, email: data.user.email ?? undefined });
    const profile = await loadRecruiterProfile(data.user.id);

    if (!profile) {
      const msg = 'Perfil de reclutador no encontrado. Contacta a soporte.';
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }

    setLoading(false);
    return { ok: true };
  };

  const signUp = async (full_name: string, email: string, password: string) => {
    setLoading(true);
    setError(null);

    if (!supabase) {
      const errMsg = 'Supabase no está configurado.';
      setError(errMsg);
      setLoading(false);
      return { ok: false, error: errMsg };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error || !data.user) {
      const msg = error?.message || 'Error al crear la cuenta.';
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }

    const { error: insertError } = await supabase.from('recruiters').insert({
      id: data.user.id,
      full_name,
      email,
      team_capacity: 20,
    });

    if (insertError) {
      const msg = insertError.message || 'Error al crear el perfil.';
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }

    setUser({ id: data.user.id, email: data.user.email ?? undefined });
    setRecruiterId(data.user.id);
    setCampaignName(full_name);
    setLoading(false);
    return { ok: true };
  };

  const signOut = async () => {
    setLoading(true);
    setError(null);

    if (supabase) {
      await supabase.auth.signOut();
    }

    setUser(null);
    setRecruiterId(null);
    setCampaignName(null);
    setLoading(false);
  };

  const saveContract = async (signatureUrl: string, ipAddress?: string) => {
    if (!supabase) {
      const errMsg = 'Supabase no está configurado.';
      setError(errMsg);
      return { ok: false, error: errMsg };
    }

    if (!recruiterId) {
      const errMsg = 'No hay perfil de reclutador activo.';
      setError(errMsg);
      return { ok: false, error: errMsg };
    }

    const { error } = await supabase.from('contracts').insert({
      recruiter_id: recruiterId,
      signature_url: signatureUrl,
      ip_address: ipAddress || null,
    });

    if (error) {
      const msg = error.message || 'Error al guardar el contrato.';
      setError(msg);
      return { ok: false, error: msg };
    }

    return { ok: true };
  };

  const value: AuthContextValue = {
    user,
    recruiterId,
    campaignName,
    loading,
    error,
    signIn,
    signUp,
    signOut,
    saveContract,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
