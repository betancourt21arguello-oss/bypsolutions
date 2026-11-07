import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
  Users,
  LayoutDashboard,
  Search,
  ArrowLeft,
  User,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { DashboardSection } from '../App';
import { useSupabaseAuth } from '../hooks/useSupabaseAuth';

interface Recruiter {
  id: string;
  full_name: string;
  alias: string | null;
  email: string | null;
  role: string | null;
  created_at: string | null;
}

export function AdminDashboard({ onBack }: { onBack: () => void }) {
  const { user: _user } = useSupabaseAuth();
  const [recruiters, setRecruiters] = useState<Recruiter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedRecruiterId, setSelectedRecruiterId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchRecruiters = async () => {
      setLoading(true);
      setError('');
      try {
        const { data, error } = await supabase
          .from('recruiters')
          .select('id, full_name, alias, email, role, created_at')
          .order('full_name', { ascending: true });

        if (error) throw error;
        setRecruiters((data || []) as Recruiter[]);
      } catch (err: any) {
        setError(err.message || 'Error al cargar reclutadores');
      } finally {
        setLoading(false);
      }
    };

    fetchRecruiters();
  }, []);

  const filteredRecruiters = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recruiters;
    return recruiters.filter((r) =>
      r.full_name.toLowerCase().includes(q) ||
      (r.alias && r.alias.toLowerCase().includes(q)) ||
      (r.email && r.email.toLowerCase().includes(q))
    );
  }, [recruiters, search]);

  const selectedRecruiter = useMemo(
    () => recruiters.find((r) => r.id === selectedRecruiterId),
    [recruiters, selectedRecruiterId]
  );

  const handleSelectRecruiter = (recruiterId: string) => {
    setSelectedRecruiterId(recruiterId);
  };

  const handleClearSelection = () => {
    setSelectedRecruiterId(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-rose-600" />
          <p className="mt-4 text-slate-500">Cargando reclutadores...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 max-w-md text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-4 text-lg font-bold text-rose-800">Error</h2>
          <p className="mt-2 text-rose-700">{error}</p>
          <button
            onClick={onBack}
            className="mt-4 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            Volver
          </button>
        </div>
      </div>
    );
  }

  if (!selectedRecruiter) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
            <div className="flex items-center gap-3">
              <button
                onClick={onBack}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 transition-colors"
                aria-label="Volver"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-slate-800">Panel de Administración</h1>
                <p className="text-sm text-slate-500">Selecciona un agente para ver su dashboard</p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6">
          <div className="mb-6">
            <label htmlFor="search" className="sr-only">
              Buscar agente
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                id="search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, alias o email..."
                className="w-full max-w-md rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="border-b border-slate-200 px-6 py-3">
              <h2 className="text-lg font-semibold text-slate-800">
                Agentes disponibles ({filteredRecruiters.length} de {recruiters.length})
              </h2>
            </div>

            {filteredRecruiters.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Users className="mx-auto h-12 w-12 text-slate-300" />
                <h3 className="mt-4 text-lg font-medium text-slate-700">No se encontraron agentes</h3>
                <p className="mt-1 text-slate-500">Intenta con otro término de búsqueda</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredRecruiters.map((recruiter) => (
                  <button
                    key={recruiter.id}
                    onClick={() => handleSelectRecruiter(recruiter.id)}
                    className="w-full px-6 py-4 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center flex-shrink-0">
                        <User className="h-5 w-5 text-rose-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{recruiter.full_name}</p>
                        <div className="flex items-center gap-2 text-sm text-slate-500 mt-0.5">
                          {recruiter.alias && (
                            <>
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-mono text-xs">
                                @{recruiter.alias}
                              </span>
                            </>
                          )}
                          {recruiter.role && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-xs">
                              {recruiter.role}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {recruiter.email && (
                        <span className="text-sm text-slate-400 hidden sm:block">{recruiter.email}</span>
                      )}
                      <LayoutDashboard className="h-5 w-5 text-slate-400 hover:text-rose-600 transition-colors" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={handleClearSelection}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 transition-colors"
              aria-label="Cambiar agente"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-slate-800">
                Vista de administrador: {selectedRecruiter.full_name}
              </h1>
              <p className="text-sm text-slate-500">
                {selectedRecruiter.alias && `Alias: @${selectedRecruiter.alias} · `}
                {selectedRecruiter.role || 'Sin rol asignado'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleClearSelection}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Cambiar agente
            </button>
            <button
              onClick={onBack}
              className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900 transition-colors"
            >
              Volver al portal
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        <DashboardSection
          user={{ id: selectedRecruiter.id, email: selectedRecruiter.email || '', user_metadata: {} }}
          role="supervisor"
          onOpenLeaderboard={() => {}}
          onOpenInformeDiario={() => {}}
        />
      </main>
    </div>
  );
}