import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Loader2, RefreshCw, Search, Unlink, UserRound, Users } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';

type RosterRow = {
  source: string;
  source_key: string;
  email: string;
  display_name: string | null;
  podio_agent: string | null;
  last_seen_at: string | null;
};

type RosterAccount = {
  email: string;
  name: string;
  alias: string;
  sources: string[];
  lastSeen: string | null;
};
type AccountFilter = 'all' | 'linked' | 'pending';

const SOURCE_LABEL: Record<string, string> = {
  empowerlink: 'EmpowerLink',
  ttai: 'TTAI',
  fieldmotion: 'FieldMotion',
  recruits: 'Reclutamiento',
  minute_credentials: 'Credenciales Minute',
  minute_eod: 'EoD Minute',
  minute_roster: 'Roster Minute',
  manual_alias: 'Vínculo manual',
};

const norm = (s: string) => s.trim().toLowerCase();
const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function unpack<T>(value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  if (value.length === 1 && value[0] && typeof value[0] === 'object') {
    const keys = Object.keys(value[0]);
    if (keys.length === 1 && Array.isArray((value[0] as Record<string, unknown>)[keys[0]])) {
      return (value[0] as Record<string, T[]>)[keys[0]];
    }
  }
  return value as T[];
}

function errorMessage(error: unknown, fallback: string) {
  const details = error && typeof error === 'object'
    ? error as { message?: unknown; code?: unknown }
    : null;
  const message = String(details?.message || (error instanceof Error ? error.message : '') || fallback);
  const code = String(details?.code || '');
  if (code === 'PGRST202' || /get_roster_general|get_roster_podio_options|roster_(upsert|delete)_minute_alias/i.test(message) && /not found|schema cache|function/i.test(message) || /could not find the function/i.test(message)) {
    return 'La función de vínculos no está instalada o su caché está desactualizada. Aplica la migración roster_general y vuelve a cargar.';
  }
  if (code === '42501' || /solo un administrador/i.test(message)) {
    return 'Tu sesión no tiene permiso de administrador para editar el roster.';
  }
  return message;
}

function formatSeen(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function RosterPanel() {
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [options, setOptions] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AccountFilter>('all');
  const [newEmail, setNewEmail] = useState('');
  const [newAgent, setNewAgent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (search = query) => {
    setLoading(true);
    setError('');
    try {
      const [rosterResult, optionsResult] = await Promise.all([
        supabase.rpc('get_roster_general', { p_search: search.trim() || null }),
        supabase.rpc('get_roster_podio_options'),
      ]);
      if (rosterResult.error) throw rosterResult.error;
      const nextRows = unpack<RosterRow>(rosterResult.data).filter((r) => r.email);
      const nextOptions = optionsResult.error ? [] : unpack<{ podio_agent: string }>(optionsResult.data)
        .map((r) => String(r.podio_agent || '').trim())
        .filter(Boolean);
      setRows(nextRows);
      setOptions(Array.from(new Set(nextOptions)).sort((a, b) => a.localeCompare(b, 'es')));
      setDrafts((current) => {
        const next = { ...current };
        for (const row of nextRows) {
          const key = norm(row.email);
          if (!(key in next)) next[key] = row.podio_agent || '';
        }
        return next;
      });
    } catch (e) {
      setError(errorMessage(e, 'No se pudo cargar el roster.'));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { void load(''); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const accounts = useMemo<RosterAccount[]>(() => {
    const groups = new Map<string, RosterAccount>();
    for (const row of rows) {
      const email = norm(row.email || '');
      if (!email) continue;
      let item = groups.get(email);
      if (!item) {
        item = {
          email,
          name: row.display_name || '',
          alias: row.podio_agent || '',
          sources: [],
          lastSeen: row.last_seen_at,
        };
        groups.set(email, item);
      } else {
        if (!item.name && row.display_name) item.name = row.display_name;
        if (!item.alias && row.podio_agent) item.alias = row.podio_agent;
        if (row.last_seen_at && (!item.lastSeen || row.last_seen_at > item.lastSeen)) item.lastSeen = row.last_seen_at;
      }
      const source = SOURCE_LABEL[row.source] || row.source;
      if (source && !item.sources.includes(source)) item.sources.push(source);
    }
    return Array.from(groups.values()).sort((a, b) => a.email.localeCompare(b.email));
  }, [rows]);

  const linkedCount = accounts.filter((a) => Boolean(a.alias)).length;
  const unlinkedCount = accounts.length - linkedCount;
  const visibleAccounts = useMemo(
    () => accounts.filter((account) => {
      if (filter === 'linked') return Boolean(account.alias);
      if (filter === 'pending') return !account.alias;
      return true;
    }),
    [accounts, filter],
  );

  const save = async (emailValue: string, aliasValue: string) => {
    const email = norm(emailValue);
    const podioAgent = aliasValue.trim();
    if (!isValidEmail(email)) {
      setError('Escribe un correo válido para crear el vínculo.');
      return;
    }
    if (!podioAgent) {
      setError('Selecciona o escribe el nombre canónico de Podio.');
      return;
    }
    setSaving(email);
    setError('');
    setNotice('');
    try {
      const { data: savedRows, error: rpcError } = await supabase.rpc('roster_upsert_minute_alias', {
        p_minute_email: email,
        p_podio_agent: podioAgent,
        p_note: 'Vínculo administrado desde /portal-app/admin → Roster',
        p_empresa: null,
        p_telefono: null,
      });
      if (rpcError) throw rpcError;
      const saved = unpack<{ minute_email: string; podio_agent: string }>(savedRows)
        .find((row) => norm(row.minute_email) === email && row.podio_agent?.trim());
      if (!saved) throw new Error('La base no confirmó el vínculo. Actualiza la página y vuelve a intentarlo.');
      setDrafts((current) => ({ ...current, [email]: saved.podio_agent }));
      setNotice(saved.podio_agent.trim() === podioAgent
        ? `Vínculo guardado: ${email} → ${saved.podio_agent}.`
        : `Vínculo guardado: ${email} → ${saved.podio_agent}. El correo de destino se resolvió al agente canónico.`);
      setNewEmail('');
      setNewAgent('');
      setFilter('all');
      setQuery(email);
      await load(email);
    } catch (e) {
      setError(errorMessage(e, 'No se pudo guardar el vínculo.'));
    } finally {
      setSaving(null);
    }
  };

  const unlink = async (email: string) => {
    if (!window.confirm(`¿Quitar el vínculo de ${email}? Sus datos de origen no se borrarán.`)) return;
    setSaving(email);
    setError('');
    setNotice('');
    try {
      const { error: rpcError } = await supabase.rpc('roster_delete_minute_alias', { p_minute_email: email });
      if (rpcError) throw rpcError;
      setNotice(`Vínculo de ${email} eliminado. Las filas fuente siguen intactas.`);
      setFilter('all');
      setQuery(email);
      await load(email);
    } catch (e) {
      setError(errorMessage(e, 'No se pudo quitar el vínculo.'));
    } finally {
      setSaving(null);
    }
  };

  const runSearch = () => { void load(query); };
  const datalistId = 'roster-podio-options';

  return (
    <section className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
      <datalist id={datalistId}>
        {options.map((name) => <option key={name} value={name} />)}
      </datalist>

      <div className="grid gap-3 sm:grid-cols-3" aria-label="Filtrar cuentas del roster">
        <button
          type="button"
          aria-pressed={filter === 'all'}
          onClick={() => setFilter('all')}
          className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${filter === 'all' ? 'border-slate-500 bg-slate-50 shadow-sm ring-1 ring-slate-300' : 'border-slate-200 bg-white'}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Correos detectados</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{accounts.length}</p>
          <p className="text-xs text-slate-500">Ver todas las cuentas</p>
        </button>
        <button
          type="button"
          aria-pressed={filter === 'linked'}
          onClick={() => setFilter('linked')}
          className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${filter === 'linked' ? 'border-emerald-500 bg-emerald-50 shadow-sm ring-1 ring-emerald-300' : 'border-emerald-200 bg-emerald-50/70'}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Vinculados</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">{linkedCount}</p>
          <p className="text-xs text-emerald-700">Filtrar vínculos guardados</p>
        </button>
        <button
          type="button"
          aria-pressed={filter === 'pending'}
          onClick={() => setFilter('pending')}
          className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${filter === 'pending' ? 'border-amber-500 bg-amber-50 shadow-sm ring-1 ring-amber-300' : 'border-amber-200 bg-amber-50/70'}`}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Pendientes de revisar</p>
          <p className="mt-1 text-2xl font-bold text-amber-900">{unlinkedCount}</p>
          <p className="text-xs text-amber-700">Filtrar correos sin vínculo</p>
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-xl bg-rose-50 p-2 text-rose-700"><UserRound className="h-5 w-5" /></div>
          <div>
            <h2 className="font-bold text-slate-900">Agregar un vínculo manual</h2>
            <p className="text-sm text-slate-500">Usa el correo de Minute y el nombre que debe recibir las horas en Podio.</p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs font-semibold text-slate-600">
            Correo de Minute
            <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} type="email" autoComplete="off" placeholder="agente@gmail.com" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100" />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Agente canónico de Podio
            <input value={newAgent} onChange={(e) => setNewAgent(e.target.value)} list={datalistId} autoComplete="off" placeholder="Nombre exacto o correo ya vinculado" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100" />
            <span className="mt-1 block font-normal text-slate-500">Si ingresas un correo, debe tener un vínculo canónico existente.</span>
          </label>
          <button type="button" onClick={() => void save(newEmail, newAgent)} disabled={Boolean(saving)} className="self-end rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-50">Vincular</button>
        </div>
      </div>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><Check className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-slate-500" />
            <div><h2 className="font-bold text-slate-900">Roster general</h2><p className="text-xs text-slate-500">Actualizado desde las tablas fuente en cada consulta</p></div>
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1 sm:w-72 sm:flex-none">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') runSearch(); }} placeholder="Buscar correo, nombre o alias" className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-rose-500" />
            </div>
            <button type="button" onClick={runSearch} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">Actualizar</span></button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" />Cargando identidades…</div>
        ) : visibleAccounts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {accounts.length === 0
              ? 'No encontramos correos para esta búsqueda.'
              : filter === 'pending'
                ? 'No hay cuentas pendientes dentro de esta búsqueda.'
                : filter === 'linked'
                  ? 'No hay vínculos guardados dentro de esta búsqueda.'
                  : 'No hay cuentas para mostrar.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleAccounts.map((account) => {
              const draft = drafts[norm(account.email)] ?? account.alias;
              const busy = saving === norm(account.email);
              return (
                <article key={account.email} className="grid gap-3 p-4 lg:grid-cols-[minmax(190px,1fr)_minmax(240px,1.2fr)_minmax(220px,1.1fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <p className="break-all text-sm font-bold text-slate-900">{account.email}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{account.name || 'Nombre pendiente'} · visto {formatSeen(account.lastSeen)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {account.sources.map((source) => <span key={source} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{source}</span>)}
                  </div>
                  <label className="text-xs font-semibold text-slate-600">
                    Alias Podio
                    <input value={draft} onChange={(e) => setDrafts((current) => ({ ...current, [norm(account.email)]: e.target.value }))} list={datalistId} autoComplete="off" placeholder="Nombre exacto del agente" className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-rose-500" />
                  </label>
                  <div className="flex gap-2 lg:justify-end">
                    <button type="button" onClick={() => void save(account.email, draft)} disabled={busy || !draft.trim()} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50 lg:flex-none"><Check className="h-4 w-4" />Guardar</button>
                    {account.alias && <button type="button" onClick={() => void unlink(account.email)} disabled={busy} title="Quitar vínculo, sin borrar datos fuente" className="inline-flex items-center justify-center rounded-xl border border-slate-200 px-3 py-2 text-slate-600 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"><Unlink className="h-4 w-4" /></button>}
                    {busy && <Loader2 className="h-4 w-4 animate-spin self-center text-slate-400" />}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <p className="border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500">
          Los vínculos se guardan en <code>eod_agent_aliases</code>. Los mismos correos alimentan el lookup de identidad de EoD, aiTrainer App y las contribuciones por correo de Podio. No se modifican contraseñas ni se fusionan personas automáticamente por nombre.
        </p>
      </div>
    </section>
  );
}
