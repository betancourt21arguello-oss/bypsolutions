# Plan: CRM Gamificado para Reclutadores ByP Solutions

## Contexto
- **Proyecto**: `D:\crm byp solutions` (Vite + React + Tailwind + Supabase)
- **Tabla `candidates` existente**: Reservada para marketplace de VAs (NO tocar)
- **Nuevas tablas**: `global_settings`, `recruiters`, `recruits`, `agents`
- **App destino**: CRM nuevo en `src/crm/` (React), empaquetado por `vite.crm.config.ts`
- **Auth**: Supabase Auth con `auth.uid()` como `recruiter_id`

---

## Fase 1: Base de Datos Supabase

### 1.1 Migración: `supabase/migrations/20240101000004_create_recruitment_tables.sql`

```sql
-- Tabla de configuración global
CREATE TABLE IF NOT EXISTS global_settings (
  id            INT PRIMARY KEY DEFAULT 1,
  total_spots   INT NOT NULL DEFAULT 100,
  updated_at    TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT single_row CHECK (id = 1)
);

-- Insertar fila inicial
INSERT INTO global_settings (id, total_spots) VALUES (1, 100) ON CONFLICT (id) DO NOTHING;

-- Tabla de reclutadores (perfil extendido más allá de auth.users)
CREATE TABLE IF NOT EXISTS recruiters (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name       TEXT NOT NULL,
  email           TEXT NOT NULL,
  team_capacity   INT NOT NULL DEFAULT 20,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- Tabla de leads/candidatos (pool general + embudo personal)
CREATE TABLE IF NOT EXISTS recruits (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name       TEXT NOT NULL,
  phone_model     TEXT NOT NULL,
  score_test      INT,
  status          TEXT NOT NULL DEFAULT 'new',  -- new, in_review, approved, rejected
  notes           TEXT,
  recruiter_id    UUID REFERENCES recruiters(id), -- NULL = Pool General
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recruits_recruiter_id ON recruits(recruiter_id);
CREATE INDEX IF NOT EXISTS idx_recruits_status ON recruits(status);

-- Tabla de agentes activos (convertidos desde recruits aprobados)
CREATE TABLE IF NOT EXISTS agents (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  recruit_id      UUID NOT NULL REFERENCES recruits(id) ON DELETE CASCADE,
  recruiter_id    UUID NOT NULL REFERENCES recruiters(id) ON DELETE CASCADE,
  active_hours    NUMERIC(6,2) NOT NULL DEFAULT 0,
  has_headmount   BOOLEAN NOT NULL DEFAULT false,
  status          TEXT NOT NULL DEFAULT 'active', -- active, at_risk, inactive
  last_upload_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agents_recruiter_id ON agents(recruiter_id);
CREATE INDEX IF NOT EXISTS idx_agents_status ON agents(status);

-- Trigger updated_at para recruits
CREATE OR REPLACE FUNCTION update_recruits_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS recruits_updated_at ON recruits;
CREATE TRIGGER recruits_updated_at
  BEFORE UPDATE ON recruits
  FOR EACH ROW
  EXECUTE FUNCTION update_recruits_updated_at();

-- Trigger updated_at para agents
CREATE OR REPLACE FUNCTION update_agents_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS agents_updated_at ON agents;
CREATE TRIGGER agents_updated_at
  BEFORE UPDATE ON agents
  FOR EACH ROW
  EXECUTE FUNCTION update_agents_updated_at();
```

### 1.2 RLS Policies

```sql
-- Habilitar RLS
ALTER TABLE global_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruiters ENABLE ROW LEVEL SECURITY;
ALTER TABLE recruits ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

-- global_settings: lectura para authenticated
CREATE POLICY "authenticated_read_global_settings"
  ON global_settings FOR SELECT TO authenticated USING (true);

-- recruiters: cada usuario ve/edita su propio perfil
CREATE POLICY "recruiter_own_profile"
  ON recruiters FOR ALL TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- recruits: SELECT si recruiter_id es NULL (pool general) o es el propio auth.uid()
CREATE POLICY "recruits_read_own_or_pool"
  ON recruits FOR SELECT TO authenticated
  USING (recruiter_id IS NULL OR recruiter_id = auth.uid());

-- recruits: UPDATE solo si recruiter_id IS NULL (para reclamar lead)
CREATE POLICY "recruits_claim_pool"
  ON recruits FOR UPDATE TO authenticated
  USING (recruiter_id IS NULL)
  WITH CHECK (recruiter_id = auth.uid());

-- recruits: INSERT solo para authenticated (crear leads manuales)
CREATE POLICY "recruits_insert_authenticated"
  ON recruits FOR INSERT TO authenticated
  WITH CHECK (true);

-- recruits: UPDATE propio recruiter_id para mover entre columnas
CREATE POLICY "recruits_update_own"
  ON recruits FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());

-- agents: cada recruiter ve sus propios agentes
CREATE POLICY "agents_read_own"
  ON agents FOR SELECT TO authenticated
  USING (recruiter_id = auth.uid());

-- agents: INSERT/UPDATE solo si recruiter_id = auth.uid()
CREATE POLICY "agents_write_own"
  ON agents FOR INSERT TO authenticated
  WITH CHECK (recruiter_id = auth.uid());

CREATE POLICY "agents_update_own"
  ON agents FOR UPDATE TO authenticated
  USING (recruiter_id = auth.uid())
  WITH CHECK (recruiter_id = auth.uid());
```

### 1.3 Función de métricas públicas

```sql
CREATE OR REPLACE FUNCTION get_public_metrics()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'rejected_candidates', (SELECT COUNT(*) FROM recruits WHERE status = 'rejected'),
    'inactive_agents',     (SELECT COUNT(*) FROM agents WHERE status = 'inactive'),
    'active_agents',       (SELECT COUNT(*) FROM agents WHERE status = 'active'),
    'at_risk_agents',      (SELECT COUNT(*) FROM agents WHERE status = 'at_risk'),
    'total_recruits',      (SELECT COUNT(*) FROM recruits),
    'total_spots',         (SELECT total_spots FROM global_settings LIMIT 1),
    'spots_remaining',     (SELECT GREATEST(total_spots - (SELECT COUNT(*) FROM agents WHERE status IN ('active','at_risk')), 0) FROM global_settings LIMIT 1)
  ) INTO result;
  RETURN result;
END;
$$;
```

> **Nota**: La función usa `SECURITY DEFINER` para que cualquier authenticated user pueda invocarla sin exponer tablas subyacentes directamente.

---

## Fase 2: Hooks React (`src/crm/hooks/`)

### 2.1 `src/crm/hooks/useAuth.ts`

```ts
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface RecruiterProfile {
  id: string;
  full_name: string;
  email: string;
  team_capacity: number;
}

export function useAuth() {
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<RecruiterProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? undefined });
        const { data } = await supabase
          .from('recruiters')
          .select('*')
          .eq('id', session.user.id)
          .single();
        if (data) setProfile(data as RecruiterProfile);
      }
      setLoading(false);
    };
    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? undefined });
        const { data } = await supabase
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
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signUp = async (email: string, password: string, full_name: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    if (data.user) {
      await supabase.from('recruiters').insert({
        id: data.user.id,
        email,
        full_name,
      });
    }
    return data;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null); setProfile(null);
  };

  return { user, profile, loading, signIn, signUp, signOut };
}
```

### 2.2 `src/crm/hooks/useGlobalPool.ts`

```ts
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface Recruit {
  id: string;
  full_name: string;
  phone_model: string;
  score_test: number | null;
  status: string;
  notes: string | null;
  recruiter_id: string | null;
  created_at: string;
}

export function useGlobalPool() {
  const [pool, setPool] = useState<Recruit[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchPool = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('recruits')
      .select('*')
      .is('recruiter_id', null)
      .order('created_at', { ascending: false });
    setPool(data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchPool(); }, []);

  const claimRecruit = async (recruitId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('No autenticado');
    const { data, error } = await supabase
      .from('recruits')
      .update({ recruiter_id: user.id, status: 'new' })
      .eq('id', recruitId)
      .is('recruiter_id', null)
      .select()
      .single();
    if (error) throw error;
    await fetchPool();
    return data;
  };

  return { pool, loading, claimRecruit, refetch: fetchPool };
}
```

### 2.3 `src/crm/hooks/useKanban.ts`

```ts
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Recruit } from './useGlobalPool';

const COLUMNS = ['new', 'in_review', 'approved', 'rejected'] as const;
export type KanbanColumn = typeof COLUMNS[number];

export interface KanbanData {
  [key: string]: Recruit[];
}

export function useKanban() {
  const [data, setData] = useState<KanbanData>({ new: [], in_review: [], approved: [], rejected: [] });
  const [loading, setLoading] = useState(true);
  const [canApprove, setCanApprove] = useState(true);

  const fetchBoard = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data: recruits } = await supabase
      .from('recruits')
      .select('*')
      .eq('recruiter_id', user.id)
      .neq('status', 'rejected')
      .order('created_at', { ascending: false });

    const board: KanbanData = { new: [], in_review: [], approved: [], rejected: [] };
    (recruits ?? []).forEach((r: Recruit) => {
      if (r.status in board) board[r.status as KanbanColumn].push(r);
    });

    const { data: metrics } = await supabase.rpc('get_public_metrics');
    setCanApprove((metrics?.spots_remaining ?? 0) > 0);
    setData(board);
    setLoading(false);
  };

  useEffect(() => { fetchBoard(); }, []);

  const moveRecruit = async (id: string, status: KanbanColumn) => {
    const { error } = await supabase
      .from('recruits')
      .update({ status })
      .eq('id', id);
    if (error) throw error;
    await fetchBoard();
  };

  const approveRecruit = async (id: string) => {
    if (!canApprove) throw new Error('Plazas agotadas');

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('No autenticado');

    const { data: recruit } = await supabase.from('recruits').select('*').eq('id', id).single();
    if (!recruit) throw new Error('Candidato no encontrado');
    if (!recruit.recruiter_id || recruit.recruiter_id !== user.id) {
      throw new Error('No puedes aprobar un candidato del Pool General sin reclamarlo primero.');
    }

    const { error: agentError } = await supabase.from('agents').insert({
      recruit_id: id,
      recruiter_id: user.id,
      active_hours: 0,
      has_headmount: false,
      status: 'active',
    });
    if (agentError) throw agentError;

    const { error } = await supabase
      .from('recruits')
      .update({ status: 'approved' })
      .eq('id', id);
    if (error) throw error;
    await fetchBoard();
  };

  return { data, loading, canApprove, moveRecruit, approveRecruit, refetch: fetchBoard };
}
```

### 2.4 `src/crm/hooks/useDashboard.ts`

```ts
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface PublicMetrics {
  rejected_candidates: number;
  inactive_agents: number;
  active_agents: number;
  at_risk_agents: number;
  total_recruits: number;
  total_spots: number;
  spots_remaining: number;
}

export interface RecruiterMetrics {
  active_count: number;
  at_risk_count: number;
  inactive_count: number;
  total_active_hours: number;
  capacity_used: number;
  capacity_total: number;
  base_income: number;
  bonus_income: number;
  extra_income: number;
  total_income: number;
}

export function useDashboard() {
  const [publicMetrics, setPublicMetrics] = useState<PublicMetrics | null>(null);
  const [myMetrics, setMyMetrics] = useState<RecruiterMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchMetrics = async () => {
    setLoading(true);
    const { data: metrics } = await supabase.rpc('get_public_metrics');
    if (metrics) setPublicMetrics(metrics as PublicMetrics);

    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: agents } = await supabase
        .from('agents')
        .select('*')
        .eq('recruiter_id', user.id);

      const active = agents?.filter(a => a.status === 'active') ?? [];
      const atRisk = agents?.filter(a => a.status === 'at_risk') ?? [];
      const inactive = agents?.filter(a => a.status === 'inactive') ?? [];
      const totalHours = active.reduce((s, a) => s + Number(a.active_hours || 0), 0);

      const bonusAgents = active.filter(a => a.active_hours >= 100);
      const baseIncome = 200;
      const bonusIncome = bonusAgents.length * 15;

      const expectedBaseHours = active.length * 100;
      const extraHours = Math.max(0, totalHours - expectedBaseHours);
      const extraIncome = extraHours * 0.15;

      const totalIncome = baseIncome + bonusIncome + extraIncome;

      const { data: profile } = await supabase.from('recruiters').select('team_capacity').eq('id', user.id).single();

      setMyMetrics({
        active_count: active.length,
        at_risk_count: atRisk.length,
        inactive_count: inactive.length,
        total_active_hours: totalHours,
        capacity_used: active.length + atRisk.length,
        capacity_total: profile?.team_capacity ?? 20,
        base_income: baseIncome,
        bonus_income: bonusIncome,
        extra_income: extraIncome,
        total_income: totalIncome,
      });
    }
    setLoading(false);
  };

  useEffect(() => { fetchMetrics(); }, []);

  return { publicMetrics, myMetrics, loading, refetch: fetchMetrics };
}
```

### 2.5 `src/crm/hooks/useTeamManager.ts`

```ts
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface TeamAgent {
  id: string;
  recruit_id: string;
  active_hours: number;
  has_headmount: boolean;
  status: 'active' | 'at_risk' | 'inactive';
  last_upload_at: string | null;
  recruits: { full_name: string; phone_model: string; score_test: number | null };
}

type FilterTab = 'active' | 'at_risk' | 'inactive';

export function useTeamManager() {
  const [agents, setAgents] = useState<TeamAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('active');
  const [spotsRemaining, setSpotsRemaining] = useState(0);

  const fetchTeam = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data } = await supabase
      .from('agents')
      .select('*, recruits(full_name, phone_model, score_test)')
      .eq('recruiter_id', user.id)
      .order('created_at', { ascending: false });

    const mapped = (data ?? []).map((a: Record<string, unknown>) => ({
      ...a,
      recruits: (a.recruits as TeamAgent['recruits']) ?? { full_name: '?', phone_model: '?', score_test: null },
    }));
    setAgents(mapped as TeamAgent[]);

    const { data: metrics } = await supabase.rpc('get_public_metrics');
    setSpotsRemaining(metrics?.spots_remaining ?? 0);
    setLoading(false);
  };

  useEffect(() => { fetchTeam(); }, []);

  const filtered = agents.filter(a => a.status === filter);

  const getUrgencyBadge = (agent: TeamAgent) => {
    if (agent.last_upload_at) {
      const daysSince = (Date.now() - new Date(agent.last_upload_at).getTime()) / (1000 * 60 * 60 * 24);
      if (daysSince > 2) return 'Llamar Inmediatamente';
    }
    return null;
  };

  const reactivateAgent = async (agentId: string) => {
    if (spotsRemaining <= 0) throw new Error('Plazas agotadas');
    const { error } = await supabase
      .from('agents')
      .update({ status: 'active' })
      .eq('id', agentId);
    if (error) throw error;
    await fetchTeam();
  };

  return { agents, filtered, loading, filter, setFilter, spotsRemaining, getUrgencyBadge, reactivateAgent, refetch: fetchTeam };
}
```

---

## Fase 3: Componentes UI (`src/crm/components/`)

### 3.1 `src/crm/components/AuthPortal.tsx`

```tsx
import { useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../hooks/useAuth';
import { cn } from '../../lib/utils';

export default function AuthPortal() {
  const { signIn, signUp, loading } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'signin') {
        await signIn(email, password);
      } else {
        await signUp(email, password, fullName);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error de autenticación');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-slate-800/80 backdrop-blur-xl border border-slate-700/50 rounded-3xl p-8 shadow-2xl"
      >
        <div className="flex justify-center mb-8">
          <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-12 w-auto" />
        </div>
        <h2 className="text-2xl font-bold text-white text-center mb-1">
          {mode === 'signin' ? 'Acceso Reclutadores' : 'Crear Cuenta'}
        </h2>
        <p className="text-slate-400 text-sm text-center mb-8">
          {mode === 'signin' ? 'Ingresa para gestionar tu equipo' : 'Regístrate como reclutador ByP'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Nombre completo</label>
              <input
                type="text"
                value={fullName}
                onChange={e => setFullName(e.target.value)}
                className="w-full h-12 px-4 rounded-xl bg-slate-900/50 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                placeholder="Tu nombre"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Correo</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-slate-900/50 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
              placeholder="tu@email.com"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className="w-full h-12 px-4 rounded-xl bg-slate-900/50 border border-slate-600 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
              placeholder="••••••••"
              required
            />
          </div>
          {error && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-rose-500/10 border border-rose-500/30 text-rose-400 text-sm rounded-xl px-4 py-3">
              {error}
            </motion.div>
          )}
          <button
            type="submit"
            disabled={loading}
            className={cn(
              'w-full h-12 rounded-xl font-bold text-white transition-all',
              'bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'shadow-lg shadow-indigo-500/25'
            )}
          >
            {loading ? 'Cargando...' : mode === 'signin' ? 'Ingresar' : 'Registrarse'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); }}
            className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors"
          >
            {mode === 'signin'
              ? '¿No tienes cuenta? Regístrate'
              : '¿Ya tienes cuenta? Ingresa'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
```

### 3.2 `src/crm/components/KanbanBoard.tsx`

```tsx
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, UserPlus, ArrowRight, AlertTriangle } from 'lucide-react';
import { useKanban } from '../hooks/useKanban';
import { useGlobalPool } from '../hooks/useGlobalPool';
import type { Recruit } from '../hooks/useGlobalPool';
import { cn } from '../../lib/utils';

const COLUMN_CONFIG = {
  new:      { label: 'Nuevos',       color: 'border-blue-400/30 bg-blue-500/5',  badge: 'bg-blue-500/20 text-blue-300' },
  in_review:{ label: 'En Revisión',  color: 'border-amber-400/30 bg-amber-500/5', badge: 'bg-amber-500/20 text-amber-300' },
  approved: { label: 'Aprobados',    color: 'border-emerald-400/30 bg-emerald-500/5', badge: 'bg-emerald-500/20 text-emerald-300' },
  rejected: { label: 'Rechazados',  color: 'border-rose-400/30 bg-rose-500/5', badge: 'bg-rose-500/20 text-rose-300' },
} as const;

function RecruitCard({ recruit }: { recruit: Recruit }) {
  const hardwareOk = ['Samsung S20+', 'Google Pixel 6', 'Google Pixel 7', 'iPhone 13+'].some(h =>
    recruit.phone_model.toLowerCase().includes(h.toLowerCase().replace('+', ''))
  );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-4 hover:border-slate-600 transition-all group"
    >
      <h4 className="text-white font-semibold text-sm mb-2">{recruit.full_name}</h4>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(
          'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase',
          hardwareOk ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
        )}>
          {hardwareOk ? '✓ Hardware OK' : '✗ Hardware NO'}
        </span>
        {recruit.score_test !== null && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700/50 text-slate-300">
            Score: {recruit.score_test}
          </span>
        )}
      </div>
      {recruit.notes && <p className="text-slate-500 text-xs mt-2 line-clamp-1">{recruit.notes}</p>}
    </motion.div>
  );
}

export default function KanbanBoard() {
  const { data, loading, canApprove, moveRecruit, approveRecruit } = useKanban();
  const { pool, claimRecruit } = useGlobalPool();
  const [activeTab, setActiveTab] = useState<'pool' | 'kanban'>('pool');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setActiveTab('pool')}
          className={cn(
            'px-4 py-2 rounded-xl text-sm font-bold transition-all',
            activeTab === 'pool'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              : 'bg-slate-800/50 text-slate-400 border border-slate-700/50 hover:text-slate-300'
          )}
        >
          <Users size={16} className="inline mr-2" />
          Pool General ({pool.length})
        </button>
        <button
          onClick={() => setActiveTab('kanban')}
          className={cn(
            'px-4 py-2 rounded-xl text-sm font-bold transition-all',
            activeTab === 'kanban'
              ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
              : 'bg-slate-800/50 text-slate-400 border border-slate-700/50 hover:text-slate-300'
          )}
        >
          Mi Embudo
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'pool' ? (
          <motion.div
            key="pool"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-3"
          >
            {pool.length === 0 ? (
              <div className="text-center py-16 text-slate-500">
                <Users size={48} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">No hay leads disponibles en el pool general</p>
              </div>
            ) : (
              pool.map(recruit => (
                <div key={recruit.id} className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 flex items-center justify-between">
                  <div>
                    <h4 className="text-white font-semibold text-sm">{recruit.full_name}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-slate-400">{recruit.phone_model}</span>
                      {recruit.score_test !== null && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700/50 text-slate-300">
                          Score: {recruit.score_test}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => claimRecruit(recruit.id)}
                    className="flex items-center gap-1 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-900 rounded-xl text-xs font-bold transition-all hover:scale-105"
                  >
                    <UserPlus size={14} />
                    Tomar Candidato
                  </button>
                </div>
              ))
            )}
          </motion.div>
        ) : (
          <motion.div
            key="kanban"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            {(Object.keys(COLUMN_CONFIG) as Array<keyof typeof COLUMN_CONFIG>).map(col => {
              const config = COLUMN_CONFIG[col];
              const recruits = data[col] ?? [];
              return (
                <motion.div
                  key={col}
                  layout
                  className={cn('rounded-2xl border p-4 min-h-[200px]', config.color)}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider">{config.label}</h3>
                    <span className={cn('text-xs font-bold px-2 py-0.5 rounded-full', config.badge)}>
                      {recruits.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {recruits.map(recruit => (
                      <div key={recruit.id} className="space-y-2">
                        <RecruitCard recruit={recruit} />
                        {col === 'in_review' && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => moveRecruit(recruit.id, 'new')}
                              className="flex-1 text-xs py-1.5 rounded-lg bg-slate-700/50 text-slate-300 hover:bg-slate-700 transition-all"
                            >
                              ← Volver
                            </button>
                            <button
                              onClick={() => moveRecruit(recruit.id, 'approved')}
                              disabled={!canApprove}
                              title={!canApprove ? 'Plazas agotadas' : ''}
                              className={cn(
                                'flex-1 text-xs py-1.5 rounded-lg font-bold transition-all flex items-center justify-center gap-1',
                                canApprove
                                  ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                                  : 'bg-slate-700/30 text-slate-600 cursor-not-allowed'
                              )}
                            >
                              <ArrowRight size={12} />
                              Aprobar
                            </button>
                            <button
                              onClick={() => moveRecruit(recruit.id, 'rejected')}
                              className="flex-1 text-xs py-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 transition-all"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                        {col === 'new' && (
                          <button
                            onClick={() => moveRecruit(recruit.id, 'in_review')}
                            className="w-full text-xs py-1.5 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 transition-all font-bold"
                          >
                            Mover a Revisión →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
```

### 3.3 `src/crm/components/DashboardPanel.tsx`

```tsx
import { motion } from 'framer-motion';
import { Flame, TrendingUp, Users, AlertTriangle, Crown, DollarSign } from 'lucide-react';
import { useDashboard } from '../hooks/useDashboard';
import { cn } from '../../lib/utils';

export default function DashboardPanel() {
  const { publicMetrics, myMetrics, loading, refetch } = useDashboard();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const spotsRemaining = publicMetrics?.spots_remaining ?? 0;
  const totalSpots = publicMetrics?.total_spots ?? 100;
  const spotsUrgency = spotsRemaining <= 10 ? 'text-rose-400' : spotsRemaining <= 25 ? 'text-amber-400' : 'text-emerald-400';
  const spotsPercent = ((totalSpots - spotsRemaining) / totalSpots) * 100;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white">Dashboard Competitivo</h2>
        <button onClick={refetch} className="text-xs text-slate-400 hover:text-white transition-colors">
          Actualizar
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          whileHover={{ scale: 1.02 }}
          className="lg:col-span-1 bg-gradient-to-br from-indigo-600 to-violet-700 rounded-3xl p-6 shadow-2xl shadow-indigo-500/20 relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-10 -mt-10" />
          <Crown className="text-amber-300 mb-4" size={28} />
          <h3 className="text-indigo-200 text-xs font-bold uppercase tracking-wider mb-2">Plazas Globales</h3>
          <div className={cn('text-5xl font-black tracking-tighter mb-2', spotsUrgency)}>
            {spotsRemaining}
          </div>
          <p className="text-indigo-200 text-sm mb-4">de {totalSpots} disponibles</p>
          <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${spotsPercent}%` }}
              transition={{ duration: 1, ease: 'easeOut' }}
              className={cn(
                'h-full rounded-full',
                spotsRemaining <= 10 ? 'bg-rose-400' : spotsRemaining <= 25 ? 'bg-amber-400' : 'bg-emerald-400'
              )}
            />
          </div>
          {spotsRemaining <= 10 && (
            <motion.div
              animate={{ opacity: [1, 0.5, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="flex items-center gap-1 mt-3 text-amber-300 text-xs font-bold"
            >
              <Flame size={14} />
              ¡Plazas casi agotadas!
            </motion.div>
          )}
        </motion.div>

        <motion.div
          whileHover={{ scale: 1.02 }}
          className="bg-slate-800/60 border border-slate-700/50 rounded-3xl p-6"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <DollarSign className="text-emerald-400" size={20} />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm">Mis Ingresos Estimados</h3>
              <p className="text-slate-500 text-xs">Base + Bonos + Horas extra</p>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Base</span>
              <span className="text-white font-bold text-sm">${myMetrics?.base_income?.toFixed(2) ?? '0.00'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Bonos ({myMetrics?.active_count ?? 0} agentes ≥100h)</span>
              <span className="text-emerald-300 font-bold text-sm">+${myMetrics?.bonus_income?.toFixed(2) ?? '0.00'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Horas extra (×$0.15)</span>
              <span className="text-amber-300 font-bold text-sm">+${myMetrics?.extra_income?.toFixed(2) ?? '0.00'}</span>
            </div>
            <div className="border-t border-slate-700 pt-2 flex justify-between items-center">
              <span className="text-white font-bold text-sm">Total Estimado</span>
              <span className="text-white font-black text-lg">
                ${myMetrics?.total_income?.toFixed(2) ?? '0.00'}
              </span>
            </div>
          </div>
        </motion.div>

        <motion.div
          whileHover={{ scale: 1.02 }}
          className="bg-slate-800/60 border border-slate-700/50 rounded-3xl p-6"
        >
          <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
            <TrendingUp size={16} className="text-indigo-400" />
            Mi Equipo
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Capacidad</span>
              <span className="text-white font-bold text-sm">
                {myMetrics?.capacity_used ?? 0}/{myMetrics?.capacity_total ?? 20}
              </span>
            </div>
            <div className="w-full h-3 bg-slate-700 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${((myMetrics?.capacity_used ?? 0) / (myMetrics?.capacity_total ?? 20)) * 100}%` }}
                className={cn(
                  'h-full rounded-full transition-all',
                  (myMetrics?.capacity_used ?? 0) >= (myMetrics?.capacity_total ?? 20)
                    ? 'bg-rose-500'
                    : (myMetrics?.capacity_used ?? 0) >= (myMetrics?.capacity_total ?? 20) * 0.8
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                )}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="text-center">
                <div className="text-emerald-400 font-black text-lg">{myMetrics?.active_count ?? 0}</div>
                <div className="text-slate-500 text-[10px]">Activos</div>
              </div>
              <div className="text-center">
                <div className="text-amber-400 font-black text-lg">{myMetrics?.at_risk_count ?? 0}</div>
                <div className="text-slate-500 text-[10px]">En Riesgo</div>
              </div>
              <div className="text-center">
                <div className="text-rose-400 font-black text-lg">{myMetrics?.inactive_count ?? 0}</div>
                <div className="text-slate-500 text-[10px]">Inactivos</div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-800/40 border border-slate-700/50 rounded-3xl p-6"
      >
        <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
          <Users size={16} className="text-slate-400" />
          Métricas Globales de la Agencia
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-rose-400 font-black text-2xl">{publicMetrics?.rejected_candidates ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Candidatos Rechazados</div>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-slate-400 font-black text-2xl">{publicMetrics?.inactive_agents ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Agentes Inactivos</div>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-emerald-400 font-black text-2xl">{publicMetrics?.active_agents ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Agentes Activos</div>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-amber-400 font-black text-2xl">{publicMetrics?.at_risk_agents ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Agentes En Riesgo</div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
```

### 3.4 `src/crm/components/TeamManager.tsx`

```tsx
import { motion } from 'framer-motion';
import { AlertTriangle, UserPlus, RotateCcw, Clock, Monitor, Activity } from 'lucide-react';
import { useTeamManager } from '../hooks/useTeamManager';
import { cn } from '../../lib/utils';

const TABS: { key: 'active' | 'at_risk' | 'inactive'; label: string; activeClasses: string; inactiveClasses: string }[] = [
  { key: 'active',  label: 'Activos',    activeClasses: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30', inactiveClasses: 'text-slate-400 hover:text-slate-300' },
  { key: 'at_risk', label: 'En Riesgo',  activeClasses: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',    inactiveClasses: 'text-slate-400 hover:text-slate-300' },
  { key: 'inactive',label: 'Inactivos',  activeClasses: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',       inactiveClasses: 'text-slate-400 hover:text-slate-300' },
];

export default function TeamManager() {
  const { filtered, loading, filter, setFilter, spotsRemaining, getUrgencyBadge, reactivateAgent } = useTeamManager();

  const hardwareOk = (phoneModel: string) =>
    ['Samsung S20+', 'Google Pixel 6', 'Google Pixel 7', 'iPhone 13+'].some(h =>
      phoneModel.toLowerCase().includes(h.toLowerCase().replace('+', ''))
    );

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-white">Gestión de Célula</h2>

      <div className="flex items-center gap-2 bg-slate-800/50 p-1 rounded-xl w-fit">
        {TABS.map(tab => {
          const isActive = filter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={cn(
                'px-4 py-2 rounded-lg text-sm font-bold transition-all',
                isActive ? tab.activeClasses : tab.inactiveClasses
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <Activity size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No hay agentes en esta categoría</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(agent => {
            const urgency = getUrgencyBadge(agent);
            const isGrayscale = agent.status === 'inactive';
            const progress = Math.min((agent.active_hours / 100) * 100, 100);

            return (
              <motion.div
                key={agent.id}
                whileHover={{ y: -4 }}
                className={cn(
                  'rounded-2xl border p-5 transition-all',
                  urgency ? 'border-rose-500/50 bg-rose-500/5' : 'border-slate-700/50 bg-slate-800/40',
                  isGrayscale && 'opacity-60 grayscale'
                )}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-black text-sm">
                      {agent.recruits?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '??'}
                    </div>
                    <div>
                      <h4 className="text-white font-bold text-sm">{agent.recruits?.full_name ?? 'Desconocido'}</h4>
                      <p className="text-slate-500 text-xs">{agent.recruits?.phone_model ?? '—'}</p>
                    </div>
                  </div>
                  {agent.has_headmount ? (
                    <span className="text-emerald-400" title="Headmount OK"><Monitor size={16} /></span>
                  ) : (
                    <span className="text-rose-400" title="Sin headmount"><Monitor size={16} /></span>
                  )}
                </div>

                {urgency && (
                  <div className="flex items-center gap-1 bg-rose-500/20 text-rose-300 text-xs font-bold px-3 py-2 rounded-lg mb-3">
                    <AlertTriangle size={14} />
                    {urgency}
                  </div>
                )}

                <div className="space-y-2 mb-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Progreso horas</span>
                    <span className="text-white font-bold">{agent.active_hours.toFixed(1)}/100h</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      className={cn(
                        'h-full rounded-full',
                        progress >= 100 ? 'bg-emerald-500' : progress >= 70 ? 'bg-amber-500' : 'bg-rose-500'
                      )}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className={cn(
                    'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase',
                    agent.status === 'active' ? 'bg-emerald-500/20 text-emerald-300' :
                    agent.status === 'at_risk' ? 'bg-amber-500/20 text-amber-300' :
                    'bg-rose-500/20 text-rose-300'
                  )}>
                    {agent.status === 'active' ? 'Activo' : agent.status === 'at_risk' ? 'En Riesgo' : 'Inactivo'}
                  </span>

                  {agent.status === 'inactive' && spotsRemaining > 0 && (
                    <button
                      onClick={() => reactivateAgent(agent.id)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-900 rounded-lg text-xs font-bold transition-all"
                    >
                      <RotateCcw size={12} />
                      Reactivar
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
```

### 3.5 `src/crm/App.tsx` (Layout principal)

```tsx
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AuthPortal } from './components/AuthPortal';
import DashboardPanel from './components/DashboardPanel';
import KanbanBoard from './components/KanbanBoard';
import TeamManager from './components/TeamManager';
import { useAuth } from './hooks/useAuth';
import {
  LayoutDashboard,
  KanbanSquare,
  Users,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

type Tab = 'dashboard' | 'kanban' | 'team';

export default function CrmApp() {
  const { user, profile, loading: authLoading, signOut } = useAuth();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <AuthPortal />;

  const navItems: { tab: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { tab: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { tab: 'kanban',    label: 'Embudo',    icon: KanbanSquare },
    { tab: 'team',      label: 'Mi Equipo', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-slate-900 flex">
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 bg-slate-800/95 backdrop-blur-xl border-r border-slate-700/50 transform transition-transform lg:translate-x-0 lg:static lg:block',
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8">
            <img src="https://bypsolutionsbpo.com/img/logo.png" alt="ByP" className="h-8 w-auto" />
            <div>
              <div className="text-white font-bold text-sm">ByP Solutions</div>
              <div className="text-slate-500 text-[10px]">CRM Reclutadores</div>
            </div>
          </div>
          <nav className="space-y-1">
            {navItems.map(item => (
              <button
                key={item.tab}
                onClick={() => { setTab(item.tab); setSidebarOpen(false); }}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all',
                  tab === item.tab
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:text-slate-300 hover:bg-slate-700/30'
                )}
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="absolute bottom-0 left-0 right-0 p-6 border-t border-slate-700/50">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold">
              {profile?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '??'}
            </div>
            <div className="min-w-0">
              <div className="text-white text-sm font-bold truncate">{profile?.full_name}</div>
              <div className="text-slate-500 text-[10px] truncate">{user.email}</div>
            </div>
          </div>
          <button
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-rose-300 hover:bg-rose-500/10 text-sm font-bold transition-all"
          >
            <LogOut size={16} />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden flex items-center justify-between p-4 bg-slate-800/80 border-b border-slate-700/50">
          <span className="text-white font-bold text-sm">ByP CRM</span>
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="text-slate-400">
            {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-8 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              {tab === 'dashboard' && <DashboardPanel />}
              {tab === 'kanban' && <KanbanBoard />}
              {tab === 'team' && <TeamManager />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}
```

### 3.6 `src/crm/main.tsx`

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import CrmApp from './App';

createRoot(document.getElementById('crm-root')!).render(
  <StrictMode>
    <CrmApp />
  </StrictMode>
);
```

### 3.7 `src/crm/index.css`

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
@import "tailwindcss";

@theme {
  --font-sans: 'Inter', ui-sans-serif, system-ui, sans-serif;
}

.line-clamp-1 {
  display: -webkit-box;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
```

### 3.8 `src/crm/lib/supabase.ts`

```ts
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = SUPABASE_URL && SUPABASE_ANON
  ? createClient(SUPABASE_URL, SUPABASE_ANON)
  : null;
```

---

## Fase 4: Integración Vite

### 4.1 Actualizar `vite.crm.config.ts`

```ts
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "crm/crm-index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
```

### 4.2 Nuevo entry HTML: `crm/crm-index.html`

```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CRM Reclutadores | ByP Solutions</title>
</head>
<body class="bg-slate-900">
  <div id="crm-root"></div>
  <script type="module" src="/src/crm/main.tsx"></script>
</body>
</html>
```

### 4.3 Agregar script al `package.json`

```json
"build:crm": "vite build --config vite.crm.config.ts"
```

---

## Fase 5: Validación

1. **SQL**: Ejecutar migración en Supabase Dashboard > SQL Editor. Verificar tablas y RLS con `\d recruits` y probar policies con `SET request.jwt.claims.sub = '<test-uuid>'`.
2. **Auth**: Probar login/signup con usuario de prueba. Verificar que `auth.uid()` se propague correctamente a `recruiters.id`.
3. **Pool General**: Insertar candidatos con `recruiter_id = NULL` desde SQL. Verificar que aparecen en Kanban Board pool y se pueden reclamar.
4. **Bloqueo de plazas**: Insertar `total_spots` registros en `agents`. Verificar que el botón "Aprobar" se deshabilita cuando `spots_remaining = 0`.
5. **Gamificación**: Verificar que los ingresos se calculan correctamente con agentes a 100h+ y horas extra acumuladas.
6. **Team Manager**: Verificar badges de urgencia cuando `last_upload_at > 2 días`. Verificar botón "Reactivar" respeta plazas disponibles.
7. **Build**: Ejecutar `npm run build:crm` y verificar output en `dist/`.

---

## Archivos a crear/modificar

| Acción | Ruta |
|--------|------|
| **Crear** | `supabase/migrations/20240101000004_create_recruitment_tables.sql` |
| **Crear** | `src/crm/lib/supabase.ts` |
| **Crear** | `src/crm/hooks/useAuth.ts` |
| **Crear** | `src/crm/hooks/useGlobalPool.ts` |
| **Crear** | `src/crm/hooks/useKanban.ts` |
| **Crear** | `src/crm/hooks/useDashboard.ts` |
| **Crear** | `src/crm/hooks/useTeamManager.ts` |
| **Crear** | `src/crm/components/AuthPortal.tsx` |
| **Crear** | `src/crm/components/KanbanBoard.tsx` |
| **Crear** | `src/crm/components/DashboardPanel.tsx` |
| **Crear** | `src/crm/components/TeamManager.tsx` |
| **Crear** | `src/crm/App.tsx` |
| **Crear** | `src/crm/main.tsx` |
| **Crear** | `src/crm/index.css` |
| **Crear** | `crm/crm-index.html` |
| **Modificar** | `vite.crm.config.ts` |
| **Modificar** | `package.json` |

---

## Riesgos y consideraciones

1. **GREATEST corregido**: Ya se actualizó la migración SQL con `GREATEST` en lugar de `GREATST`.
2. **`phone_model` matching**: El check de hardware en el frontend hace matching parcial. Asegurar que los valores en BD coincidan con los strings del enum (`Samsung S20+`, `iPhone 13+`, etc.).
3. **RLS + validación frontend**: Las policies de `agents` restringen por `recruiter_id = auth.uid()`. `approveRecruit` también valida en el hook que `recruit.recruiter_id` no sea NULL y coincida con el usuario autenticado antes de crear el agente.
4. **Framer Motion Layout**: Las columnas y tarjetas del Kanban usan `layout` para animaciones suaves al mover items entre columnas.
5. **Tailwind CSS v4 + clases dinámicas**: En TeamManager se reemplazó el patrón `bg-${color}-500/20` (no soportado en Tailwind v4) por mapeo estático de clases por tab, evitando clases dinámicas que no se generan.
6. **`SECURITY DEFINER`**: La función `get_public_metrics` corre con privilegios de owner. Asegurar que no se pueda hacer SQL injection desde parámetros (no hay parámetros, es segura).
