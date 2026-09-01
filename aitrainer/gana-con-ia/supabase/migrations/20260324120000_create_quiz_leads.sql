-- ByP Solutions · Quiz de calificación de empresas
-- Migración para persistir cada respuesta del flujo de evaluación.
-- Compatible con PostgreSQL / Supabase.

create extension if not exists "pgcrypto";

create table if not exists public.leads (
  id bigserial primary key,
  owner_name text not null,
  email text not null,
  business_name text not null,
  rif text not null,
  address text not null,
  motivation text not null,
  situation text not null,
  sector text not null,
  activities text[] not null default '{}',
  worker_count integer not null,
  hours_per_worker integer not null,
  estimated_hours integer not null,
  estimated_revenue integer not null,
  has_volume boolean not null,
  guarantees_voluntary boolean not null,
  guarantees_authenticity boolean not null,
  fit_score integer not null,
  qualified boolean not null,
  status text not null,
  fail_reason text,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.leads is
  'Respuestas completas del quiz de calificación ByP Solutions.';

comment on column public.leads.answers is
  'Snapshot JSON de todas las respuestas del quiz para auditoría.';

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_email_idx on public.leads (email);
create index if not exists leads_qualified_idx on public.leads (qualified);
create index if not exists leads_sector_idx on public.leads (sector);
create index if not exists leads_status_idx on public.leads (status);

alter table public.leads enable row level security;

-- Inserción y lectura solo desde el backend (service role / conexión directa).
-- No se exponen políticas de INSERT anónimo: el quiz guarda vía API server-side.

drop policy if exists "Service role can manage leads" on public.leads;

-- Si usa Supabase, las operaciones del servidor con la service role bypass RLS.
-- Esta política permite lectura autenticada interna si más adelante se conecta un dashboard.
create policy "Authenticated read leads"
  on public.leads
  for select
  to authenticated
  using (true);
