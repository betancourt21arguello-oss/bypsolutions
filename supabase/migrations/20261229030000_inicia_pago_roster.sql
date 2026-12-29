-- El roster identifica al agente; los datos de pago no se publican en él.
create table public.onboarding_pagos_roster (
  lead_id uuid primary key references public.onboarding_leads(id) on delete cascade,
  roster_email text not null references public.rooster_interno(email) on update cascade,
  binance_id text not null check (binance_id ~ '^[a-zA-Z0-9@._-]{6,}$'),
  updated_at timestamptz not null default now()
);

alter table public.onboarding_pagos_roster enable row level security;
revoke all on public.onboarding_pagos_roster from public, anon, authenticated;

create index if not exists onboarding_leads_minute_email_norm_idx
  on public.onboarding_leads (lower(btrim(minute_email)));

-- Compatibilidad de solo lectura: conservar un dato legado inequívoco del
-- mismo correo de Minute. Nunca cruzar por nombre ni por el correo de contacto.
create function public.onboarding_pago_binance_legado(p_minute_email text)
returns text
language sql stable
set search_path = public
as $$
  select case when count(distinct id) = 1 then min(id) end
  from (
    select nullif(btrim(t.binance_id), '') as id
    from public.equipo_tier2 t
    where lower(btrim(t.email)) = lower(btrim(p_minute_email))
    union all
    select nullif(btrim(e.binance_id), '')
    from public.equipo_empowerlink e
    where lower(btrim(e.email)) = lower(btrim(p_minute_email))
       or lower(btrim(e.correo_institucional)) = lower(btrim(p_minute_email))
  ) datos;
$$;
revoke all on function public.onboarding_pago_binance_legado(text) from public, anon, authenticated;

-- La API verifica la sesión de Minute antes de llamar este RPC. Si existe
-- un registro inactivo, no se intenta resolver el pago por el flujo legado.
create function public.onboarding_pago_roster(p_minute_email text, p_binance_id text default null)
returns table (activo boolean, binance_id text, updated_at timestamptz)
language plpgsql security definer
set search_path = public
as $$
declare
  v_lead public.onboarding_leads;
  v_email text := nullif(lower(btrim(p_minute_email)), '');
  v_roster_email text;
begin
  select l.* into strict v_lead
  from public.onboarding_leads l
  where lower(btrim(l.minute_email)) = v_email
  for no key update;

  if v_lead.estado <> 'activo' then
    return query select false, null::text, null::timestamptz;
    return;
  end if;

  select r.email into v_roster_email from public.rooster_interno r
  where r.email = lower(btrim(v_lead.email));
  if v_roster_email is null then
    raise exception 'Agente activo sin fila en el roster';
  end if;

  if p_binance_id is not null then
    return query
      insert into public.onboarding_pagos_roster as p (lead_id, roster_email, binance_id)
      values (v_lead.id, v_roster_email, btrim(p_binance_id))
      on conflict (lead_id) do update set
        roster_email = excluded.roster_email,
        binance_id = excluded.binance_id,
        updated_at = now()
      returning true, p.binance_id, p.updated_at;
  else
    return query
      select true, coalesce(p.binance_id, public.onboarding_pago_binance_legado(v_email)), p.updated_at
      from (values (v_lead.id)) as l(id)
      left join public.onboarding_pagos_roster p on p.lead_id = l.id and p.roster_email = v_roster_email;
  end if;
exception
  when no_data_found then return;
  when too_many_rows then raise exception 'Correo de Minute asociado a más de un registro de onboarding';
end;
$$;
revoke all on function public.onboarding_pago_roster(text, text) from public, anon, authenticated;
grant execute on function public.onboarding_pago_roster(text, text) to service_role;

-- El supervisor solo ve si hay dato de pago, no el Binance ID.
create or replace function public.onboarding_pagos_equipo()
returns table (lead_id uuid, tiene_pago boolean)
language sql stable security definer
set search_path = public
as $$
  select l.id,
    r.email is not null
    and nullif(btrim(l.minute_email), '') is not null
    and not exists (
      select 1 from public.onboarding_leads otro
      where otro.id <> l.id and lower(btrim(otro.minute_email)) = lower(btrim(l.minute_email))
    )
    and coalesce(p.binance_id, public.onboarding_pago_binance_legado(l.minute_email)) is not null
  from public.onboarding_leads l
  left join public.rooster_interno r on r.email = lower(btrim(l.email))
  left join public.onboarding_pagos_roster p on p.lead_id = l.id and p.roster_email = r.email
  where public.onboarding_es_equipo(auth.uid())
    and l.estado = 'activo'
    and (
      l.supervisor_id = auth.uid()::text
      or exists (
        select 1 from public.recruiters a
        where a.id = auth.uid() and a.role in ('admin', 'super_admin', 'director', 'gerente')
      )
    );
$$;
revoke all on function public.onboarding_pagos_equipo() from public, anon;
grant execute on function public.onboarding_pagos_equipo() to authenticated;
