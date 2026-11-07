-- ============================================================================
-- Quiz "Entrena la IA" · experiencia Minute, motivación/exclusividad,
-- atribución de ads y auditoría de Meta Conversions API.
--
-- Aditivo e idempotente. Aplicar ANTES de desplegar el quiz: el INSERT del lead
-- escribe estas columnas y fallaría si no existen.
-- ============================================================================

-- 1) Columnas nuevas en el lead ---------------------------------------------
alter table public."formulario-aitrainer"
  add column if not exists experiencia_minute boolean,
  add column if not exists experiencia_verificada boolean,
  add column if not exists minute_email text,
  add column if not exists minute_code text,
  add column if not exists minute_code_match boolean,
  add column if not exists minute_check_status text,
  add column if not exists minute_minutos numeric(10,2),
  add column if not exists minute_videos integer,
  add column if not exists minute_rechazados integer,
  add column if not exists tier_evaluacion text,
  add column if not exists motivacion text,
  add column if not exists acepta_exclusividad boolean,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content text,
  add column if not exists utm_term text,
  add column if not exists fbclid text,
  add column if not exists fbc text,
  add column if not exists fbp text,
  add column if not exists referrer text,
  add column if not exists landing_url text,
  add column if not exists contacted_at timestamptz,
  add column if not exists contacted_by text,
  add column if not exists experiments jsonb;

comment on column public."formulario-aitrainer".experiencia_minute is
  'El candidato declaró que ya grabó con Minute.';
comment on column public."formulario-aitrainer".experiencia_verificada is
  'true solo cuando la validación pasiva encontró el correo y el código coincidió.';
comment on column public."formulario-aitrainer".minute_check_status is
  'verified | found_code_mismatch | not_found | error | not_attempted';
comment on column public."formulario-aitrainer".tier_evaluacion is
  'tier1 | tier2_pendiente | tier2_verificado';
comment on column public."formulario-aitrainer".experiments is
  'Asignación A/B: [{"name":"hours","variant":"120"}]';

-- 2) Índices para medir campañas y tiers ------------------------------------
create index if not exists idx_formulario_aitrainer_utm
  on public."formulario-aitrainer" (utm_source, utm_campaign, created_at desc);

create index if not exists idx_formulario_aitrainer_tier
  on public."formulario-aitrainer" (tier_evaluacion);

-- 3) Auditoría de eventos enviados a Meta CAPI ------------------------------
create table if not exists public.meta_capi_events (
  id bigserial primary key,
  lead_id uuid,
  event_name text not null,
  event_id text not null,
  status text,
  response jsonb,
  created_at timestamptz not null default now(),
  unique (lead_id, event_name, event_id)
);

alter table public.meta_capi_events enable row level security;
-- Sin policies para anon/authenticated: solo service_role (y la Pages Function).

create index if not exists idx_meta_capi_events_lead
  on public.meta_capi_events (lead_id, created_at desc);

comment on table public.meta_capi_events is
  'Un registro por evento enviado a Meta Conversions API (dedupe por lead/evento/event_id).';

-- 4) Vista de atribución por campaña ---------------------------------------
create or replace view public.quiz_attribution_summary as
select
  coalesce(utm_source, '(none)')   as utm_source,
  coalesce(utm_medium, '(none)')   as utm_medium,
  coalesce(utm_campaign, '(none)') as utm_campaign,
  coalesce(utm_content, '(none)')  as utm_content,
  count(*) as leads,
  count(*) filter (where experiencia_minute is false) as tier1,
  count(*) filter (where experiencia_minute and not experiencia_verificada) as tier2_pendiente,
  count(*) filter (where experiencia_verificada) as tier2_verificado,
  count(*) filter (where contacted_at is not null) as contactados,
  round(avg(fit_score), 0) as score_promedio
from public."formulario-aitrainer"
where origen = 'quiz-aitrainer'
group by 1, 2, 3, 4;
