-- ============================================================
-- Fase 3 · Onboarding de headmount (aitrainer/inicia -> portal-app)
-- ------------------------------------------------------------
-- Flujo del lead (estado):
--   revision  -> pool (comodato o compra) / freelancers (propio)
--   aprobado  -> supervisor activó (comodato con envío, compra)
--   activo    -> tiene tier y pasó a "Mi equipo"
--   rechazado -> eliminado por el supervisor
--
-- Reglas:
--   * Comodato: aprobar exige envío (decidir existente).
--   * Compra: el código del headmount se valida AQUÍ (portal), después
--     de crear la cuenta de Minute. El agente solo ve la instrucción.
--   * Propio: no entra al pool; el admin lo asigna a un supervisor.
--   * Activar: exige cuenta de Minute creada y tier 0..3.
-- ============================================================

-- 1) Catálogo de organizaciones de Minute (código de registro por tipo).
create table if not exists public."minute-orgs" (
  titulo text null,
  org text null,
  type text null
);

alter table public."minute-orgs" enable row level security;
revoke all on public."minute-orgs" from anon, authenticated;

-- 2) Columnas nuevas del lead.
alter table public.onboarding_leads
  add column if not exists tier smallint check (tier between 0 and 3),
  add column if not exists minute_org text,
  add column if not exists equipo_activado_at timestamptz,
  add column if not exists activado_por text;

alter table public.onboarding_leads drop constraint if exists onboarding_leads_estado_check;
alter table public.onboarding_leads add constraint onboarding_leads_estado_check
  check (estado in ('en_popup', 'cuenta_creada', 'headmount_pregunta', 'revision',
                    'aprobado', 'activo', 'rechazado', 'eliminado'));

-- 3) Helper: el caller puede gestionar este lead (admin o supervisor asignado).
create or replace function public.onboarding_puede_gestionar(p_lead_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_sup text;
begin
  if not public.onboarding_es_equipo(auth.uid()) then
    return false;
  end if;
  if exists (
    select 1 from public.recruiters r
    where r.id = auth.uid() and r.role in ('admin', 'super_admin', 'director', 'gerente')
  ) then
    return true;
  end if;
  select l.supervisor_id into v_sup from public.onboarding_leads l where l.id = p_lead_id;
  return v_sup is not null and v_sup = auth.uid()::text;
end;
$$;

revoke all on function public.onboarding_puede_gestionar(uuid) from public, anon;
grant execute on function public.onboarding_puede_gestionar(uuid) to authenticated;

-- 4) Guardar paso: ahora también guarda la contraseña de Minute que eligió el agente.
create or replace function public.onboarding_guardar_paso(
  p_token text,
  p_paso text,
  p_datos jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
DECLARE
  v_row public.onboarding_leads%ROWTYPE;
BEGIN
  IF p_paso NOT IN ('email', 'device', 'details', 'entorno', 'popup', 'creando', 'headmount', 'comprar', 'comodato', 'revision') THEN
    RAISE EXCEPTION 'paso_invalido';
  END IF;

  SELECT * INTO v_row FROM public.onboarding_leads l WHERE l.token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'token_invalido';
  END IF;
  IF v_row.estado IN ('revision', 'aprobado', 'activo', 'rechazado', 'eliminado') THEN
    RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
  END IF;

  UPDATE public.onboarding_leads l
     SET nombre = COALESCE(NULLIF(btrim(p_datos->>'nombre'), ''), l.nombre),
         telefono = COALESCE(NULLIF(btrim(p_datos->>'telefono'), ''), l.telefono),
         fecha_nacimiento = COALESCE(NULLIF(p_datos->>'fechaNacimiento', '')::date, l.fecha_nacimiento),
         referido_por = COALESCE(NULLIF(btrim(p_datos->>'referidoPor'), ''), l.referido_por),
         equipo = COALESCE(NULLIF(p_datos->>'equipo', ''), l.equipo),
         equipo_verificacion = COALESCE(NULLIF(p_datos->>'equipoVerificacion', ''), l.equipo_verificacion),
         entorno = COALESCE(NULLIF(p_datos->>'entorno', ''), l.entorno),
         minute_password = COALESCE(NULLIF(p_datos->>'minutePassword', ''), l.minute_password),
         paso = p_paso,
         actualizado_at = now()
   WHERE l.id = v_row.id
   RETURNING * INTO v_row;

  RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
END;
$$;

-- 5) Pool: comodato y compra (propio no entra al pool).
create or replace function public.onboarding_pool()
returns table (
  id uuid,
  nombre text,
  email text,
  cedula text,
  telefono text,
  entorno text,
  headmount_choice text,
  headmount_codigo text,
  headmount_paid boolean,
  oficina jsonb,
  estado text,
  supervisor_id text,
  tomado_at timestamptz,
  creado_at timestamptz,
  contrato_firmado_at timestamptz,
  shipping_mode text,
  decidido_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.nombre, l.email, l.cedula, l.telefono, l.entorno,
         l.headmount_choice, l.headmount_codigo, l.headmount_paid, l.oficina,
         l.estado, l.supervisor_id, l.tomado_at, l.creado_at, l.contrato_firmado_at,
         l.shipping_mode, l.decidido_at
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and l.headmount_choice in ('comodato', 'comprar')
    and l.estado in ('revision', 'aprobado', 'rechazado')
  order by (l.supervisor_id is null) desc, l.creado_at desc;
$$;

revoke all on function public.onboarding_pool() from public, anon;
grant execute on function public.onboarding_pool() to authenticated;

-- 6) Mis leads: en onboarding y en mi equipo del supervisor (admin: todos los asignados).
create or replace function public.onboarding_mis_leads()
returns table (
  id uuid,
  nombre text,
  email text,
  cedula text,
  telefono text,
  entorno text,
  headmount_choice text,
  headmount_codigo text,
  headmount_paid boolean,
  activado_at timestamptz,
  oficina jsonb,
  estado text,
  supervisor_id text,
  tomado_at timestamptz,
  creado_at timestamptz,
  shipping_mode text,
  minute_email text,
  minute_org text,
  minute_created_at timestamptz,
  tier smallint,
  equipo_activado_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.nombre, l.email, l.cedula, l.telefono, l.entorno,
         l.headmount_choice, l.headmount_codigo, l.headmount_paid, l.activado_at, l.oficina,
         l.estado, l.supervisor_id, l.tomado_at, l.creado_at, l.shipping_mode,
         l.minute_email, l.minute_org, l.minute_created_at, l.tier, l.equipo_activado_at
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and l.estado in ('revision', 'aprobado', 'activo', 'rechazado')
    and (
      l.supervisor_id = auth.uid()::text
      or (
        l.supervisor_id is not null
        and exists (
          select 1 from public.recruiters r
          where r.id = auth.uid() and r.role in ('admin', 'super_admin', 'director', 'gerente')
        )
      )
    )
  order by l.tomado_at desc nulls last, l.creado_at desc;
$$;

revoke all on function public.onboarding_mis_leads() from public, anon;
grant execute on function public.onboarding_mis_leads() to authenticated;

-- 7) Contraseña que escribió el agente en su formulario (para prefijar el modal).
create or replace function public.onboarding_clave_agente(p_lead_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clave text;
begin
  if not public.onboarding_puede_gestionar(p_lead_id) then
    raise exception 'no autorizado';
  end if;
  select l.minute_password into v_clave from public.onboarding_leads l where l.id = p_lead_id;
  return v_clave;
end;
$$;

revoke all on function public.onboarding_clave_agente(uuid) from public, anon;
grant execute on function public.onboarding_clave_agente(uuid) to authenticated;

-- 8) Catálogo de organizaciones para el dropdown del modal.
create or replace function public.onboarding_minute_orgs()
returns table (titulo text, org text, type text)
language sql
stable
security definer
set search_path = public
as $$
  select m.titulo, m.org, m.type
  from public."minute-orgs" m
  where public.onboarding_es_equipo(auth.uid())
    and m.org is not null
  order by m.titulo;
$$;

revoke all on function public.onboarding_minute_orgs() from public, anon;
grant execute on function public.onboarding_minute_orgs() to authenticated;

-- 9) Compra: aprobar (activar) sin envío; el código se valida después.
create or replace function public.onboarding_aprobar_compra(p_lead_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.onboarding_leads;
begin
  if not public.onboarding_puede_gestionar(p_lead_id) then
    raise exception 'no autorizado';
  end if;
  select * into l from public.onboarding_leads where id = p_lead_id for update;
  if l.headmount_choice is distinct from 'comprar' then
    raise exception 'la solicitud no es de compra';
  end if;
  update public.onboarding_leads
     set estado = 'aprobado', decidido_at = now(), actualizado_at = now()
   where id = p_lead_id;
  return jsonb_build_object('ok', true, 'estado', 'aprobado');
end;
$$;

revoke all on function public.onboarding_aprobar_compra(uuid) from public, anon;
grant execute on function public.onboarding_aprobar_compra(uuid) to authenticated;

-- 10) Registrar la cuenta de Minute creada desde el portal.
create or replace function public.onboarding_registrar_minute(
  p_lead_id uuid,
  p_email text,
  p_password text,
  p_org text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.onboarding_puede_gestionar(p_lead_id) then
    raise exception 'no autorizado';
  end if;
  update public.onboarding_leads
     set minute_email = lower(btrim(p_email)),
         minute_password = coalesce(nullif(p_password, ''), minute_password),
         minute_org = nullif(btrim(coalesce(p_org, '')), ''),
         minute_created_at = coalesce(minute_created_at, now()),
         minute_error = null,
         actualizado_at = now()
   where id = p_lead_id;
  if not found then
    raise exception 'lead no encontrado';
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.onboarding_registrar_minute(uuid, text, text, text) from public, anon;
grant execute on function public.onboarding_registrar_minute(uuid, text, text, text) to authenticated;

-- 11) Validar el código impreso en el headmount comprado (lo hace el supervisor).
create or replace function public.onboarding_validar_codigo_equipo(
  p_lead_id uuid,
  p_codigo text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
  l public.onboarding_leads;
  v_row public.headmount_codigos;
begin
  if not public.onboarding_puede_gestionar(p_lead_id) then
    raise exception 'no autorizado';
  end if;
  select * into l from public.onboarding_leads where id = p_lead_id for update;
  if l.headmount_choice is distinct from 'comprar' then
    return jsonb_build_object('ok', false, 'reason', 'no_es_compra');
  end if;
  if l.minute_created_at is null then
    return jsonb_build_object('ok', false, 'reason', 'cuenta_no_creada');
  end if;
  if l.activado_at is not null then
    return jsonb_build_object('ok', true, 'reason', 'ya_activado', 'codigo', l.headmount_codigo);
  end if;
  if v_codigo !~ '^[0-9A-F]{4}-[0-9A-F]{4}$' then
    return jsonb_build_object('ok', false, 'reason', 'codigo_invalido');
  end if;

  update public.headmount_codigos
     set usado_at = now(), lead_id = l.id
   where codigo = v_codigo and usado_at is null
  returning * into v_row;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'codigo_invalido');
  end if;

  update public.onboarding_leads
     set headmount_codigo = v_codigo,
         headmount_paid = true,
         activado_at = now(),
         actualizado_at = now()
   where id = l.id;

  return jsonb_build_object('ok', true, 'reason', 'activado', 'codigo', v_codigo);
end;
$$;

revoke all on function public.onboarding_validar_codigo_equipo(uuid, text) from public, anon;
grant execute on function public.onboarding_validar_codigo_equipo(uuid, text) to authenticated;

-- 12) Activar: asigna tier (0..3) y pasa el lead a "Mi equipo".
create or replace function public.onboarding_activar_tier(
  p_lead_id uuid,
  p_tier smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.onboarding_leads;
begin
  if not public.onboarding_puede_gestionar(p_lead_id) then
    raise exception 'no autorizado';
  end if;
  if p_tier is null or p_tier not between 0 and 3 then
    return jsonb_build_object('ok', false, 'reason', 'tier_invalido');
  end if;
  select * into l from public.onboarding_leads where id = p_lead_id for update;
  if l.minute_created_at is null then
    return jsonb_build_object('ok', false, 'reason', 'cuenta_no_creada');
  end if;
  if l.headmount_choice = 'comodato' and l.estado <> 'aprobado' then
    return jsonb_build_object('ok', false, 'reason', 'envio_no_aprobado');
  end if;
  if l.headmount_choice = 'comprar' and l.activado_at is null then
    return jsonb_build_object('ok', false, 'reason', 'codigo_no_validado');
  end if;
  update public.onboarding_leads
     set tier = p_tier,
         estado = 'activo',
         equipo_activado_at = now(),
         activado_por = auth.uid()::text,
         actualizado_at = now()
   where id = p_lead_id;
  return jsonb_build_object('ok', true, 'estado', 'activo');
end;
$$;

revoke all on function public.onboarding_activar_tier(uuid, smallint) from public, anon;
grant execute on function public.onboarding_activar_tier(uuid, smallint) to authenticated;

-- 13) Freelancers (headmount propio) para asignarlos a un supervisor.
create or replace function public.onboarding_freelancers()
returns table (
  id uuid,
  nombre text,
  email text,
  cedula text,
  telefono text,
  entorno text,
  estado text,
  supervisor_id text,
  creado_at timestamptz,
  minute_created_at timestamptz,
  tier smallint
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.nombre, l.email, l.cedula, l.telefono, l.entorno, l.estado,
         l.supervisor_id, l.creado_at, l.minute_created_at, l.tier
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and l.headmount_choice = 'propio'
    and l.estado in ('revision', 'aprobado', 'activo')
  order by (l.supervisor_id is null) desc, l.creado_at desc;
$$;

revoke all on function public.onboarding_freelancers() from public, anon;
grant execute on function public.onboarding_freelancers() to authenticated;

-- 14) Asignar un freelancer a un supervisor (solo admin).
create or replace function public.onboarding_asignar_supervisor(
  p_lead_id uuid,
  p_supervisor_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.recruiters r
    where r.id = auth.uid() and r.role in ('admin', 'super_admin', 'director', 'gerente')
  ) then
    raise exception 'solo administradores';
  end if;
  update public.onboarding_leads
     set supervisor_id = p_supervisor_id,
         tomado_por = auth.uid()::text,
         tomado_at = now(),
         actualizado_at = now()
   where id = p_lead_id and headmount_choice = 'propio';
  if not found then
    raise exception 'freelancer no encontrado';
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.onboarding_asignar_supervisor(uuid, text) from public, anon;
grant execute on function public.onboarding_asignar_supervisor(uuid, text) to authenticated;

-- 15) Supervisores disponibles para asignar.
create or replace function public.onboarding_supervisores()
returns table (id text, etiqueta text)
language sql
stable
security definer
set search_path = public
as $$
  select r.id::text,
         coalesce(to_jsonb(r)->>'nombre', to_jsonb(r)->>'name', to_jsonb(r)->>'email', r.id::text)
  from public.recruiters r
  where public.onboarding_es_equipo(auth.uid())
    and r.role in ('supervisor', 'onboarding', 'admin', 'gerente', 'super_admin', 'director');
$$;

revoke all on function public.onboarding_supervisores() from public, anon;
grant execute on function public.onboarding_supervisores() to authenticated;
