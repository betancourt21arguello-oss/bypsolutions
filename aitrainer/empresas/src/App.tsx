import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import ComerciosPanel from "./components/ComerciosPanel";
import { supabase } from "./supabase";

export default function App() {
  const [session, setSession] = useState<Session | null>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setSession(null);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      setSession(data.session);
      if (sessionError) setError(sessionError.message);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) setSession(nextSession);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const iniciarSesion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!supabase) {
      setError("Supabase no está configurado.");
      return;
    }
    setLoading(true);
    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (loginError) setError(loginError.message);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : String(loginError));
    } finally {
      setLoading(false);
    }
  };

  const cerrarSesion = async () => {
    if (!supabase) return;
    setError(null);
    const { error: logoutError } = await supabase.auth.signOut();
    if (logoutError) setError(logoutError.message);
  };

  if (!supabase) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-sm text-rose-800 shadow-sm">
          Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en la configuración.
        </div>
      </main>
    );
  }

  if (session === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-sm text-slate-500 shadow-sm">Verificando acceso…</div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <form onSubmit={iniciarSesion} className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">EmpowerLink</p>
          <h1 className="mt-2 text-xl font-bold text-slate-900">Producción y calidad</h1>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Acceso reservado para supervisores y administradores.</p>
          <label className="mt-5 block text-xs font-semibold text-slate-700">
            Correo
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
          <label className="mt-3 block text-xs font-semibold text-slate-700">
            Contraseña
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
          {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="mt-5 w-full rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? "Ingresando…" : "Ingresar"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto mb-5 flex max-w-6xl items-center justify-between gap-3">
        <span className="truncate text-xs text-slate-500">{session.user.email}</span>
        <button
          type="button"
          onClick={cerrarSesion}
          className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Cerrar sesión
        </button>
      </div>
      {error && <p role="alert" className="mx-auto mb-4 max-w-6xl rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
      <ComerciosPanel />
    </main>
  );
}
