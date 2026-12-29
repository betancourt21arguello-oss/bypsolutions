-- ============================================================
-- Fase 3b · Aviso "Falta datos de pago" y contrato por tipo de Minute
-- ------------------------------------------------------------
-- El Binance ID del agente vive en equipo_tier2 / equipo_empowerlink
-- (mismo origen que lee aitrainer/app). El tipo de contrato sale del
-- código de Minute del agente (minute-orgs.type).
-- ============================================================

-- 1) Pago por agente de Mi equipo (lo usa el portal).
create or replace function public.onboarding_pagos_equipo()
returns table (lead_id uuid, tiene_pago boolean)
language sql
stable
security definer
set search_path = public
as $$
  select l.id,
    exists (
      select 1 from public.equipo_tier2 t
      where lower(t.email) = lower(l.email)
        and nullif(btrim(t.binance_id), '') is not null
    )
    or exists (
      select 1 from public.equipo_empowerlink e
      where lower(e.email) = lower(l.email)
        and nullif(btrim(e.binance_id), '') is not null
    )
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and l.estado = 'activo'
    and (
      l.supervisor_id = auth.uid()::text
      or exists (
        select 1 from public.recruiters r
        where r.id = auth.uid() and r.role in ('admin', 'super_admin', 'director', 'gerente')
      )
    );
$$;

revoke all on function public.onboarding_pagos_equipo() from public, anon;
grant execute on function public.onboarding_pagos_equipo() to authenticated;

-- 2) Contrato del agente (lo llama la app del agente con service role).
create or replace function public.onboarding_contrato_por_email(p_email text)
returns table (
  lead_id uuid,
  minute_org text,
  org_type text,
  supervisor_alias text,
  contrato_firmado_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id,
         l.minute_org,
         lower(btrim(m.type)),
         (
           select coalesce(to_jsonb(r)->>'alias', to_jsonb(r)->>'nombre')
           from public.recruiters r
           where r.id::text = l.supervisor_id
           limit 1
         ),
         l.contrato_firmado_at
  from public.onboarding_leads l
  left join public."minute-orgs" m on m.org = l.minute_org
  where lower(l.minute_email) = lower(btrim(coalesce(p_email, '')))
  limit 1;
$$;

revoke all on function public.onboarding_contrato_por_email(text) from public, anon, authenticated;
grant execute on function public.onboarding_contrato_por_email(text) to service_role;
