import { useState, useEffect, useCallback } from "react";
import { supabase, HAS_SUPABASE, signIn, signOut, getSession, getUserRole } from "@/lib/supabase";

export interface AdminAuthState {
  adminId: string | null;
  email: string | null;
  loading: boolean;
  error: string | null;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
}

export function useAdminAuth(): AdminAuthState {
  const [adminId, setAdminId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadRole = useCallback(async (authUserId: string) => {
    const { role, error: roleError } = await getUserRole();
    if (roleError || !role) {
      setIsAdmin(false);
      setAdminId(null);
      setEmail(null);
      return;
    }
    if (role === "admin") {
      setIsAdmin(true);
      setAdminId(authUserId);
    } else {
      setIsAdmin(false);
      setAdminId(null);
      setEmail(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      setLoading(true);
      setError(null);
      if (!HAS_SUPABASE || !supabase) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await getSession();
        const session = data.session;
        if (!mounted) return;
        if (session?.user) {
          setEmail(session.user.email ?? null);
          await loadRole(session.user.id);
        } else {
          setAdminId(null);
          setEmail(null);
          setIsAdmin(false);
        }
      } catch (e) {
        console.error("Admin auth init error:", e);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const { data: listener } = supabase?.auth?.onAuthStateChange(
      async (_event, session) => {
        if (!mounted) return;
        setError(null);
        if (session?.user) {
          setEmail(session.user.email ?? null);
          await loadRole(session.user.id);
        } else {
          setAdminId(null);
          setEmail(null);
          setIsAdmin(false);
        }
        setLoading(false);
      }
    );

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadRole]);

  const login = useCallback(async (loginEmail: string, password: string) => {
    setLoading(true);
    setError(null);
    if (!HAS_SUPABASE || !supabase) {
      const msg = "Supabase no configurado.";
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }
    try {
      const { data, error: signInError } = await signIn(loginEmail, password);
      if (signInError || !data.user) {
        const msg = signInError?.message || "Credenciales inválidas.";
        setError(msg);
        setLoading(false);
        return { ok: false, error: msg };
      }
      setEmail(data.user.email ?? loginEmail);
      const { role, error: roleError } = await getUserRole();
      if (roleError || !role) {
        const msg = "No se pudo verificar el rol del usuario.";
        setError(msg);
        await signOut();
        setLoading(false);
        return { ok: false, error: msg };
      }
      if (role !== "admin") {
        const msg = "Acceso denegado. Se requiere rol de administrador.";
        setError(msg);
        setAdminId(null);
        setEmail(null);
        setIsAdmin(false);
        await signOut();
        setLoading(false);
        return { ok: false, error: msg };
      }
      setAdminId(data.user.id);
      setIsAdmin(true);
      setLoading(false);
      return { ok: true };
    } catch (e: any) {
      const msg = e.message || "Error inesperado al iniciar sesión.";
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }
  }, []);

  const logout = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (HAS_SUPABASE && supabase) {
        await signOut();
      }
    } catch (e) {
      console.error("Logout error:", e);
    } finally {
      setAdminId(null);
      setEmail(null);
      setIsAdmin(false);
      setLoading(false);
    }
  }, []);

  return { adminId, email, loading, error, isAdmin, login, logout };
}
