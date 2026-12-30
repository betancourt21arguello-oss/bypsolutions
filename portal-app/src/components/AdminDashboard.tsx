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
  Coins,
  Sparkles,
} from 'lucide-react';
import { DashboardSection, RecruiterDashboard } from '../App';
import FinanzasPanel from './FinanzasPanel';
import { RosterPanel } from './RosterPanel';
import { RelacionarPanel } from './RelacionarPanel';
import { FreelancersPanel } from './Onboarding/FreelancersPanel';
import { useSupabaseAuth } from '../hooks/useSupabaseAuth';
import { normalizarNombre } from '../lib/racha';
import { mensajeDeError } from '../lib/utils';
import type { Relacionar } from '../lib/relacionar';

interface Recruiter {
  id: string;
  full_name: string;
  alias: string | null;
  email: string | null;
  role: string | null;
  created_at: string | null;
}

/**
 * Panel de ADMIN (solo existe en /portal-app/admin — no está en el NAV).
 * El menú de estas tres secciones vive en el SIDEBAR izquierdo (App.tsx
 * muestra solo las entradas de admin cuando section === 'admin'):
 *  · Agentes: todos los agentes con estado 'activo', con selector de tier
 *    (fija podio_tier_mes vía podio_set_tier_manual) y alta/edición del
 *    "ajuste manual" de un bono en dinero (guardar_ajuste_manual_podio_dolares).
 *  · Ver como: lista de reclutadores y supervisores; abrir SU panel tal cual
 *    ellos lo ven (reclutador → RecruiterDashboard; supervisor/admin →
 *    DashboardSection con su rol real).
 *  · Relacionar: cuentas de Minute creadas con sufijo, por marcar.
 *  · Finanzas: nómina del mes — agentes (motor del podio), supervisores
 *    (idéntico a su portal) y empresas (horas válidas × $3).
 */
export type AdminTab = 'agentes' | 'vercomo' | 'finanzas' | 'roster' | 'relacionar' | 'freelancers';

const SUBTITULO_TAB: Record<AdminTab, string> = {
  agentes: 'Agentes activos: tier y bonos en dinero',
  vercomo: 'Ver el portal como un reclutador o supervisor',
  finanzas: 'Nómina del mes: agentes, supervisores y empresas',
  roster: 'Identidades, correos y vínculo manual con Podio',
  relacionar: 'Cuentas de Minute creadas con sufijo, por marcar',
  freelancers: 'Headmount propio: asigna cada freelancer a un supervisor',
};

export function AdminDashboard({
  tab,
  relacionar,
  onBack,
  theme,
  toggleTheme,
}: {
  tab: AdminTab;
  relacionar: Relacionar;
  onBack: () => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
}) {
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
              <p className="text-sm text-slate-500">{SUBTITULO_TAB[tab]}</p>
            </div>
          </div>
          {/* El menú es el sidebar izquierdo: aquí solo queda el tab activo. */}
          <span className="rounded-full bg-rose-50 px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-rose-700">
            {tab === 'agentes' ? 'Agentes' : tab === 'vercomo' ? 'Ver como' : tab === 'finanzas' ? 'Finanzas' : tab === 'freelancers' ? 'Freelancers' : tab === 'relacionar' ? 'Relacionar' : 'Roster'}
          </span>
        </div>
      </header>

      {tab === 'agentes' && <AgentesPanel />}
      {tab === 'vercomo' && (
        <VerComoPanel onBack={onBack} theme={theme} toggleTheme={toggleTheme} />
      )}
      {tab === 'finanzas' && <FinanzasPanel />}
      {tab === 'roster' && <RosterPanel />}
      {tab === 'relacionar' && <RelacionarPanel relacionar={relacionar} />}
      {tab === 'freelancers' && <FreelancersPanel />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Agentes activos: tier manual + ajuste de bono en dinero
// ---------------------------------------------------------------------------

interface TierFila {
  tier: number;
  rango: string | null;
}

interface AjusteFila {
  dolares: number;
  concepto: string | null;
  fecha: string;
}

const OPCIONES_TIER: { valor: string; etiqueta: string }[] = [
  { valor: '0|base', etiqueta: 'Tier 0' },
  { valor: '1|base', etiqueta: 'Tier 1' },
  { valor: '2|base', etiqueta: 'Tier 2' },
  { valor: '2|pro', etiqueta: 'Tier 2 Pro' },
  { valor: '2|elite', etiqueta: 'Tier 2 Elite' },
];

/** 'YYYY-MM-DD' de hoy en America/Caracas (formato sv-SE = ISO). */
function hoyCaracas(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
}

function AgentesPanel() {
  const mes = useMemo(() => hoyCaracas().slice(0, 7), []);
  const [agentes, setAgentes] = useState<{ nombre: string }[]>([]);
  const [tiers, setTiers] = useState<Map<string, TierFila>>(new Map());
  const [ajustes, setAjustes] = useState<Map<string, AjusteFila>>(new Map());
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [guardandoTier, setGuardandoTier] = useState<string | null>(null);

  // Modal de ajuste en dinero.
  const [ajusteTarget, setAjusteTarget] = useState<string | null>(null);
  const [ajusteMonto, setAjusteMonto] = useState('');
  const [ajusteConcepto, setAjusteConcepto] = useState('');
  const [ajusteFecha, setAjusteFecha] = useState(hoyCaracas);
  const [guardandoAjuste, setGuardandoAjuste] = useState(false);

  const cargar = async () => {
    setCargando(true);
    setError('');
    try {
      const [eq, tj, aj] = await Promise.all([
        supabase.rpc('get_equipo_global'),
        supabase.rpc('get_podio_tier_mes', { p_desde: mes, p_hasta: mes }),
        supabase.rpc('get_podio_ajustes_manuales', { p_mes: mes }),
      ]);
      if (eq.error) throw eq.error;
      // Solo agentes con estado guardado 'activo' (el filtro del usuario).
      const activos = ((eq.data as { nombre: string; estado: string | null }[]) || [])
        .filter((m) => m.estado === 'activo')
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      setAgentes(activos.map((m) => ({ nombre: m.nombre })));

      if (tj.error) {
        console.warn('[admin] get_podio_tier_mes', tj.error.message);
      }
      if (aj.error) {
        console.warn('[admin] get_podio_ajustes_manuales', aj.error.message);
      }
      setTiers(
        new Map(
          (((tj.data as { nombre: string; tier: number; rango: string | null }[]) || [])).map(
            (r) => [normalizarNombre(r.nombre), { tier: Number(r.tier), rango: r.rango }] as const
          )
        )
      );
      setAjustes(
        new Map(
          (((aj.data as
            | { nombre: string; ajuste_manual_dolares: number | null; ajuste_manual_concepto: string | null; ajuste_manual_fecha: string }[]
            | null) || [])).map(
            (r) =>
              [
                normalizarNombre(r.nombre),
                {
                  dolares: Number(r.ajuste_manual_dolares ?? 0),
                  concepto: r.ajuste_manual_concepto,
                  fecha: r.ajuste_manual_fecha,
                },
              ] as const
          )
        )
      );
    } catch (e: unknown) {
      setError(mensajeDeError(e, 'Error al cargar agentes'));
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return agentes;
    return agentes.filter((a) => a.nombre.toLowerCase().includes(q));
  }, [agentes, busqueda]);

  const cambiarTier = async (nombre: string, valor: string) => {
    const [tierStr, rango] = valor.split('|');
    const tier = Number(tierStr);
    setGuardandoTier(nombre);
    try {
      const { error: rpcError } = await supabase.rpc('podio_set_tier_manual', {
        p_nombre: nombre,
        p_tier: tier,
        p_rango: rango,
      });
      if (rpcError) throw rpcError;
      setTiers((prev) => {
        const next = new Map(prev);
        next.set(normalizarNombre(nombre), { tier, rango });
        return next;
      });
    } catch (e: unknown) {
      alert(mensajeDeError(e, 'No se pudo guardar el tier'));
    } finally {
      setGuardandoTier(null);
    }
  };

  const abrirAjuste = (nombre: string) => {
    const actual = ajustes.get(normalizarNombre(nombre));
    setAjusteTarget(nombre);
    setAjusteMonto(actual ? String(actual.dolares) : '');
    setAjusteConcepto(actual?.concepto ?? '');
    setAjusteFecha(actual?.fecha ?? hoyCaracas());
  };

  const guardarAjuste = async () => {
    if (!ajusteTarget) return;
    const monto = Number(ajusteMonto);
    if (!Number.isFinite(monto) || monto < 0) {
      alert('El monto debe ser un número mayor o igual a 0.');
      return;
    }
    setGuardandoAjuste(true);
    try {
      const { error: rpcError } = await supabase.rpc('guardar_ajuste_manual_podio_dolares', {
        p_nombre: ajusteTarget,
        p_dolares: monto,
        p_concepto: ajusteConcepto.trim() || 'Ajuste manual (bono en dinero)',
        p_fecha: ajusteFecha,
      });
      if (rpcError) throw rpcError;
      const clave = normalizarNombre(ajusteTarget);
      setAjustes((prev) => {
        const next = new Map(prev);
        next.set(clave, {
          dolares: monto,
          concepto: ajusteConcepto.trim() || 'Ajuste manual (bono en dinero)',
          fecha: ajusteFecha,
        });
        return next;
      });
      setAjusteTarget(null);
    } catch (e: unknown) {
      alert(mensajeDeError(e, 'No se pudo guardar el ajuste'));
    } finally {
      setGuardandoAjuste(false);
    }
  };

  if (cargando) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-rose-600" />
          <p className="mt-3 text-sm text-slate-500">Cargando agentes...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-3 text-lg font-bold text-rose-800">Error</h2>
          <p className="mt-1 text-sm text-rose-700">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar agente..."
            className="w-72 rounded-lg border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
          />
        </div>
        <p className="text-sm text-slate-500">
          <span className="font-semibold text-slate-700">{visibles.length}</span> de{' '}
          {agentes.length} agentes activos · mes {mes}
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-[1fr_auto_auto] gap-4 border-b border-slate-200 bg-slate-50 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <span>Agente</span>
          <span className="w-44">Tier del mes</span>
          <span className="w-56">Bono en dinero (USD)</span>
        </div>

        {visibles.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Users className="mx-auto h-12 w-12 text-slate-300" />
            <h3 className="mt-4 text-lg font-medium text-slate-700">
              No hay agentes con estado activo
            </h3>
            <p className="mt-1 text-sm text-slate-500">Intenta con otro término de búsqueda</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibles.map((agente) => {
              const clave = normalizarNombre(agente.nombre);
              const tier = tiers.get(clave);
              const valorTier = tier
                ? `${tier.tier}|${tier.rango ?? 'base'}`
                : '';
              const ajuste = ajustes.get(clave);
              const tierOpciones = new Set(OPCIONES_TIER.map((o) => o.valor));
              return (
                <div
                  key={agente.nombre}
                  className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-6 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-rose-100">
                      <User className="h-4 w-4 text-rose-600" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {agente.nombre}
                      </p>
                      {!tier && (
                        <p className="text-xs text-slate-400">Sin cálculo este mes</p>
                      )}
                    </div>
                  </div>

                  <div className="w-44">
                    <select
                      value={tierOpciones.has(valorTier) ? valorTier : ''}
                      disabled={guardandoTier === agente.nombre}
                      onChange={(e) => {
                        if (e.target.value) void cambiarTier(agente.nombre, e.target.value);
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-700 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 disabled:opacity-60"
                    >
                      {!tierOpciones.has(valorTier) && (
                        <option value="" disabled>
                          {tier ? `Tier ${tier.tier}` : '—'}
                        </option>
                      )}
                      {OPCIONES_TIER.map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.etiqueta}
                        </option>
                      ))}
                    </select>
                    {guardandoTier === agente.nombre && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                        <Loader2 className="h-3 w-3 animate-spin" /> Guardando...
                      </p>
                    )}
                  </div>

                  <div className="flex w-56 items-center justify-between gap-2">
                    {ajuste && ajuste.dolares > 0 ? (
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 text-sm font-semibold text-emerald-700">
                          <Coins className="h-4 w-4" /> ${ajuste.dolares.toFixed(2)}
                        </p>
                        <p className="truncate text-xs text-slate-500" title={ajuste.concepto ?? ''}>
                          {ajuste.concepto ?? 'Ajuste manual'} · {ajuste.fecha}
                        </p>
                      </div>
                    ) : (
                      <span className="text-sm text-slate-400">Sin ajuste</span>
                    )}
                    <button
                      onClick={() => abrirAjuste(agente.nombre)}
                      className="flex-shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                      {ajuste && ajuste.dolares > 0 ? 'Editar' : 'Agregar'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-400">
        El tier fija la fila del mes en podio_tier_mes (no la toca el cálculo
        automático del día 1). El bono en dinero se suma tal cual al pago del
        mes, sin pasar por horas.
      </p>

      {/* Modal: ajuste de bono en dinero */}
      {ajusteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-800">
              <Sparkles className="h-5 w-5 text-amber-500" />
              Ajuste manual — bono en dinero
            </h3>
            <p className="mt-1 text-sm text-slate-500">{ajusteTarget}</p>

            <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="ajuste-monto">
              Monto en USD
            </label>
            <input
              id="ajuste-monto"
              type="number"
              min="0"
              step="0.01"
              value={ajusteMonto}
              onChange={(e) => setAjusteMonto(e.target.value)}
              placeholder=" ej. 50"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />

            <label className="mt-3 block text-sm font-medium text-slate-700" htmlFor="ajuste-concepto">
              Concepto
            </label>
            <input
              id="ajuste-concepto"
              type="text"
              value={ajusteConcepto}
              onChange={(e) => setAjusteConcepto(e.target.value)}
              placeholder=" ej. Bono por desempeño"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />

            <label className="mt-3 block text-sm font-medium text-slate-700" htmlFor="ajuste-fecha">
              Fecha
            </label>
            <input
              id="ajuste-fecha"
              type="date"
              value={ajusteFecha}
              onChange={(e) => setAjusteFecha(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setAjusteTarget(null)}
                disabled={guardandoAjuste}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                onClick={() => void guardarAjuste()}
                disabled={guardandoAjuste}
                className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {guardandoAjuste && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar ajuste
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// VER COMO — lista de reclutadores Y supervisores; abrir SU panel tal cual
// ellos lo ven: reclutador → RecruiterDashboard; supervisor/admin →
// DashboardSection con el rol real (nada de role="supervisor" hardcodeado).
// ---------------------------------------------------------------------------

/** Chip de rol con color propio (supervisor azul, admin púrpura, resto gris). */
function RolChip({ role }: { role: string | null }) {
  const estilo =
    role === 'supervisor'
      ? 'bg-blue-50 text-blue-700'
      : role === 'admin'
      ? 'bg-purple-50 text-purple-700'
      : 'bg-slate-100 text-slate-600';
  const etiqueta =
    role === 'supervisor' ? 'Supervisor' : role === 'admin' ? 'Admin' : role || 'sin rol';
  return <span className={`px-2 py-0.5 rounded text-xs font-semibold ${estilo}`}>{etiqueta}</span>;
}

function VerComoPanel({
  onBack,
  theme,
  toggleTheme,
}: {
  onBack: () => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
}) {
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
    return recruiters.filter(
      (r) =>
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
      <div className="flex items-center justify-center py-24">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-rose-600" />
          <p className="mt-3 text-sm text-slate-500">Cargando equipo...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <div className="mx-auto max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-600" />
          <h2 className="mt-3 text-lg font-bold text-rose-800">Error</h2>
          <p className="mt-1 text-sm text-rose-700">{error}</p>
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
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="mb-5">
          <h2 className="text-lg font-bold text-slate-800">Ver como</h2>
          <p className="text-sm text-slate-500">
            Elige un reclutador o supervisor y verás su panel tal cual ellos lo ven.
          </p>
        </div>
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

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-6 py-3">
            <h2 className="text-lg font-semibold text-slate-800">
              Reclutadores y supervisores ({filteredRecruiters.length} de {recruiters.length})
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
                        {recruiter.role && <RolChip role={recruiter.role} />}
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
      </div>
    );
  }

  // El rol REAL de la ficha decide qué panel se renderiza: un reclutador ve
  // su RecruiterDashboard; supervisor/admin ven DashboardSection con su rol.
  const rolVista =
    selectedRecruiter.role === 'reclutador'
      ? 'reclutador'
      : selectedRecruiter.role === 'admin'
      ? 'admin'
      : 'supervisor';
  const usuarioVista = {
    id: selectedRecruiter.id,
    email: selectedRecruiter.email || '',
    user_metadata: {},
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            Vista de administrador: {selectedRecruiter.full_name}
          </h2>
          <p className="flex items-center gap-2 text-sm text-slate-500">
            {selectedRecruiter.alias && <span>@{selectedRecruiter.alias}</span>}
            <RolChip role={selectedRecruiter.role} />
            <span className="text-slate-400">· panel tal cual lo ve {rolVista}</span>
          </p>
        </div>
        <div className="flex gap-2">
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

      {rolVista === 'reclutador' ? (
        <RecruiterDashboard
          user={usuarioVista}
          /* "Cerrar sesión" en modo vista sale del modo (nunca cierra al admin). */
          onLogout={handleClearSelection}
          theme={theme}
          toggleTheme={toggleTheme}
        />
      ) : (
        <DashboardSection
          user={usuarioVista}
          role={rolVista}
          onOpenLeaderboard={() => {}}
          onOpenInformeDiario={() => {}}
        />
      )}
    </div>
  );
}
