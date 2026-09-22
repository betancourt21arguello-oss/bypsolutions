import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

let supabase: SupabaseClient;

export function initSupabase(url: string, anonKey: string) {
  supabase = createClient(url, anonKey);
}

export { supabase };

export function useSupabaseAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<'supervisor' | 'reclutador' | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  /** Consulta el rol del usuario en la tabla recruiters */
  const fetchRole = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('recruiters')
        .select('role')
        .eq('id', userId)
        .single();
      if (error) throw error;
      setRole(data?.role ?? 'reclutador');
    } catch {
      // Si falla la consulta (p.ej. usuario sin perfil), por defecto reclutador
      setRole('reclutador');
    }
  };

  useEffect(() => {
    // getSession puede lanzar "Failed to fetch" si la red/proxy está caído;
    // se maneja para no romper el arranque ni ensuciar la consola con
    // promesas sin catch (TypeError: Failed to fetch en _refreshAccessToken).
    supabase.auth
      .getSession()
      .then(({ data }) => {
        const sessionUser = data.session?.user ?? null;
        setIsAuthenticated(!!data.session);
        setUser(sessionUser);
        if (sessionUser) {
          fetchRole(sessionUser.id);
        } else {
          setRole(null);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.warn(
          '[auth] No se pudo verificar la sesión (error de red). Verifica tu conexión, proxy o VPN:',
          err?.message || err
        );
        setIsAuthenticated(false);
        setUser(null);
        setRole(null);
        setLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user ?? null;
      setIsAuthenticated(!!session);
      setUser(sessionUser);
      if (sessionUser) {
        fetchRole(sessionUser.id);
      } else {
        setRole(null);
      }
      setLoading(false);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string) => {
    const { error, data } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.user;
  };

  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setIsAuthenticated(false);
    setUser(null);
  };

  const resetPassword = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw error;
  };

  return { isAuthenticated, user, role, loading, login, logout, resetPassword };
}
