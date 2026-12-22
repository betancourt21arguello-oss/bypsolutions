-- ============================================================
-- Onboarding nuevo: lead, pool de supervisores y credenciales de Minute
-- ------------------------------------------------------------
-- El formulario publico no escribe directo en tablas: las edge functions
-- usan service role y las RPC de abajo validan token/rol. Anon no tiene
-- privilegios sobre estas tablas.
-- ============================================================

create table if not exists public.onboarding_leads (
  id uuid primary key default gen_random_uuid(),
  token text not null default replace(gen_random_uuid()::text, '-', ''),
  nombre text not null,
  email text not null,
  cedula text not null,
  nacionalidad text not null check (nacionalidad in ('V', 'E')),
  telefono text not null,
  fecha_nacimiento date not null,
  referido_por text,
  equipo text not null check (equipo in ('iphone', 'samsung', 'pixel')),
  equipo_verificacion text not null default 'no_verificable'
    check (equipo_verificacion in ('verificado', 'no_verificable', 'bloqueado')),
  entorno text not null check (entorno in ('comercial', 'residencial')),
  minute_email text,
  minute_password text,
  minute_created_at timestamptz,
  minute_error text,
  headmount_choice text check (headmount_choice in ('propio', 'comprar', 'comodato')),
  headmount_order text,
  headmount_paid boolean not null default false,
  oficina jsonb,
  contrato_hash text,
  contrato_firmado_at timestamptz,
  estado text not null default 'en_popup'
    check (estado in ('en_popup', 'cuenta_creada', 'headmount_pregunta', 'revision', 'aprobado', 'rechazado', 'eliminado')),
  supervisor_id text,
  tomado_por text,
  tomado_at timestamptz,
  recordatorio_enviado_at timestamptz,
  creado_at timestamptz not null default now(),
  actualizado_at timestamptz not null default now(),
  constraint onboarding_leads_token_key unique (token),
  constraint onboarding_leads_email_key unique (email)
);

create index if not exists onboarding_leads_estado_idx on public.onboarding_leads (estado, creado_at desc);
create index if not exists onboarding_leads_supervisor_idx on public.onboarding_leads (supervisor_id, tomado_at desc);

alter table public.onboarding_leads enable row level security;

-- Sin policies para anon/authenticated: solo service_role (edge functions)
-- y las RPC SECURITY DEFINER de abajo.
revoke all on public.onboarding_leads from anon, authenticated;

-- ------------------------------------------------------------
-- Helpers de rol
-- ------------------------------------------------------------
create or replace function public.onboarding_es_equipo(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.recruiters r
    where r.id = p_uid
      and r.role in ('supervisor', 'onboarding', 'admin', 'gerente', 'super_admin', 'director')
  );
$$;

revoke all on function public.onboarding_es_equipo(uuid) from public, anon;
grant execute on function public.onboarding_es_equipo(uuid) to authenticated;

-- ------------------------------------------------------------
-- Registrar el lead antes del popup. Devuelve el token que usan todas
-- las llamadas siguientes (crear Minute, enviar comodato).
-- ------------------------------------------------------------
create or replace function public.onboarding_start(
  p_nombre text,
  p_email text,
  p_cedula text,
  p_nacionalidad text,
  p_telefono text,
  p_fecha_nacimiento date,
  p_referido_por text,
  p_equipo text,
  p_equipo_verificacion text,
  p_entorno text
)
returns table (id uuid, token text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_row public.onboarding_leads;
begin
  if length(btrim(coalesce(p_nombre, ''))) < 2 then
    raise exception 'nombre requerido';
  end if;
  if v_email not like '%_@_%._%' then
    raise exception 'correo invalido';
  end if;
  if p_nacionalidad not in ('V', 'E') then
    raise exception 'nacionalidad invalida';
  end if;
  if p_equipo not in ('iphone', 'samsung', 'pixel') then
    raise exception 'equipo invalido';
  end if;
  if p_entorno not in ('comercial', 'residencial') then
    raise exception 'entorno invalido';
  end if;

  select * into v_row
  from public.onboarding_leads
  where email = v_email
  limit 1;

  if found then
    -- Si el lead ya esta en un estado final, no se reutiliza para un nuevo flujo.
    if v_row.estado in ('revision', 'aprobado', 'rechazado', 'eliminado') then
      raise exception 'correo ya registrado';
    end if;
    return query select v_row.id, v_row.token;
    return;
  end if;

  insert into public.onboarding_leads (
    nombre, email, cedula, nacionalidad, telefono, fecha_nacimiento,
    referido_por, equipo, equipo_verificacion, entorno, estado
  ) values (
    btrim(p_nombre), v_email, btrim(p_cedula), p_nacionalidad, btrim(p_telefono),
    p_fecha_nacimiento, nullif(btrim(coalesce(p_referido_por, '')), ''),
    p_equipo, p_equipo_verificacion, p_entorno, 'en_popup'
  )
  returning * into v_row;

  return query select v_row.id, v_row.token;
end;
$$;

revoke all on function public.onboarding_start(
  text, text, text, text, text, date, text, text, text, text
) from public, anon;
grant execute on function public.onboarding_start(
  text, text, text, text, text, date, text, text, text, text
) to anon, authenticated;

-- ------------------------------------------------------------
-- Guardar las credenciales de Minute (lo escribe la edge function
-- con service role, pero la RPC permite reintento idempotente).
-- ------------------------------------------------------------
create or replace function public.onboarding_save_minute(
  p_token text,
  p_minute_email text,
  p_minute_password text,
  p_agente_nombre text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.onboarding_leads
  set minute_email = lower(btrim(p_minute_email)),
      minute_password = p_minute_password,
      minute_created_at = now(),
      minute_error = null,
      estado = 'headmount_pregunta',
      actualizado_at = now()
  where token = p_token
    and (minute_created_at is null or minute_password is null);

  if not found then
    -- Si ya tenia credenciales, es un reintento exitoso: no se sobreescriben.
    update public.onboarding_leads
    set estado = 'headmount_pregunta', actualizado_at = now()
    where token = p_token;
  end if;
end;
$$;

revoke all on function public.onboarding_save_minute(text, text, text, text) from public, anon;
grant execute on function public.onboarding_save_minute(text, text, text, text) to anon, authenticated;

-- ------------------------------------------------------------
-- Enviar el lead al pool y marcarlo como revision.
-- ------------------------------------------------------------
create or replace function public.onboarding_submit(
  p_token text,
  p_headmount_choice text,
  p_headmount_order text,
  p_headmount_paid boolean,
  p_oficina jsonb,
  p_contrato_hash text,
  p_contrato_firmado_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_headmount_choice not in ('propio', 'comprar', 'comodato') then
    raise exception 'seleccion de headmount invalida';
  end if;

  update public.onboarding_leads
  set headmount_choice = p_headmount_choice,
      headmount_order = nullif(btrim(coalesce(p_headmount_order, '')), ''),
      headmount_paid = coalesce(p_headmount_paid, false),
      oficina = p_oficina,
      contrato_hash = nullif(btrim(coalesce(p_contrato_hash, '')), ''),
      contrato_firmado_at = p_contrato_firmado_at,
      estado = 'revision',
      actualizado_at = now()
  where token = p_token
    and estado in ('en_popup', 'cuenta_creada', 'headmount_pregunta')
  returning id into v_id;

  if v_id is null then
    -- Puede ser un reintento del mismo envio.
    select id into v_id from public.onboarding_leads where token = p_token and estado = 'revision';
    if v_id is null then
      raise exception 'lead no encontrado o estado invalido';
    end if;
  end if;

  return v_id;
end;
$$;

revoke all on function public.onboarding_submit(
  text, text, text, boolean, jsonb, text, timestamptz
) from public, anon;
grant execute on function public.onboarding_submit(
  text, text, text, boolean, jsonb, text, timestamptz
) to anon, authenticated;

-- ------------------------------------------------------------
-- Pool para supervisores. Solo equipo autorizado; devuelve datos sin
-- credenciales de Minute.
-- ------------------------------------------------------------
create or replace function public.onboarding_pool()
returns table (
  id uuid,
  nombre text,
  email text,
  cedula text,
  telefono text,
  entorno text,
  headmount_choice text,
  headmount_order text,
  headmount_paid boolean,
  oficina jsonb,
  estado text,
  supervisor_id text,
  tomado_at timestamptz,
  creado_at timestamptz,
  minute_created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.nombre, l.email, l.cedula, l.telefono, l.entorno,
         l.headmount_choice, l.headmount_order, l.headmount_paid, l.oficina,
         l.estado, l.supervisor_id, l.tomado_at, l.creado_at, l.minute_created_at
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and l.estado in ('revision', 'aprobado', 'rechazado')
  order by (l.supervisor_id is null) desc, l.creado_at desc;
$$;

revoke all on function public.onboarding_pool() from public, anon;
grant execute on function public.onboarding_pool() to authenticated;

-- ------------------------------------------------------------
-- Tomar un lead del pool. Asigna al caller si esta libre; si ya lo
-- tenia, devuelve su fila (idempotente).
-- ------------------------------------------------------------
create or replace function public.onboarding_tomar(p_lead_id uuid)
returns table (id uuid, supervisor_id text, tomado_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  l public.onboarding_leads;
begin
  if not public.onboarding_es_equipo(auth.uid()) then
    raise exception 'no autorizado';
  end if;

  select * into l
  from public.onboarding_leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'lead no encontrado';
  end if;

  if l.supervisor_id is not null and l.supervisor_id <> v_uid then
    raise exception 'lead ya asignado a otro supervisor';
  end if;

  update public.onboarding_leads
  set supervisor_id = v_uid,
      tomado_por = v_uid,
      tomado_at = now(),
      actualizado_at = now()
  where id = p_lead_id;

  return query select l.id, v_uid, now();
end;
$$;

revoke all on function public.onboarding_tomar(uuid) from public, anon;
grant execute on function public.onboarding_tomar(uuid) to authenticated;

-- ------------------------------------------------------------
-- Credenciales de Minute. Solo el supervisor asignado o equipo admin.
-- ------------------------------------------------------------
create or replace function public.onboarding_credenciales(p_lead_id uuid)
returns table (email text, password text, minute_created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  l public.onboarding_leads;
begin
  if not public.onboarding_es_equipo(auth.uid()) then
    raise exception 'no autorizado';
  end if;

  select * into l
  from public.onboarding_leads
  where id = p_lead_id;

  if not found then
    raise exception 'lead no encontrado';
  end if;

  if l.supervisor_id is not null
     and l.supervisor_id <> v_uid
     and not exists (
       select 1 from public.recruiters r
       where r.id = auth.uid()
         and r.role in ('admin', 'super_admin', 'director', 'gerente')
     )
  then
    raise exception 'no autorizado para este lead';
  end if;

  return query select l.minute_email, l.minute_password, l.minute_created_at
  from public.onboarding_leads
  where id = p_lead_id and l.minute_email is not null;
end;
$$;

revoke all on function public.onboarding_credenciales(uuid) from public, anon;
grant execute on function public.onboarding_credenciales(uuid) to authenticated;

-- ------------------------------------------------------------
-- Leads elegibles para el correo de reunion a los 3 dias.
-- La edge function consume esto y marca recordatorio_enviado_at.
-- ------------------------------------------------------------
create or replace function public.onboarding_resume_due(p_days integer default 3)
returns table (
  id uuid,
  token text,
  nombre text,
  email text,
  paso text,
  entorno text
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.token, l.nombre, l.email,
         case
           when l.minute_created_at is null then 'minute'
           when l.headmount_choice is null then 'headmount'
           else 'comodato'
         end,
         l.entorno
  from public.onboarding_leads l
  where l.creado_at < now() - (p_days || ' days')::interval
    and l.estado in ('en_popup', 'cuenta_creada', 'headmount_pregunta')
    and l.recordatorio_enviado_at is null
    and l.email is not null;
$$;

revoke all on function public.onboarding_resume_due(integer) from public, anon;
grant execute on function public.onboarding_resume_due(integer) to service_role;

-- Marca el envio del recordatorio (para que el cron no envie dos veces).
create or replace function public.onboarding_mark_reminded(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.onboarding_leads
  set recordatorio_enviado_at = now(), actualizado_at = now()
  where id = p_id and recordatorio_enviado_at is null;
  return found;
end;
$$;

revoke all on function public.onboarding_mark_reminded(uuid) from public, anon;
grant execute on function public.onboarding_mark_reminded(uuid) to service_role;

-- ------------------------------------------------------------
-- Leer el borrador para reanudar tras cerrar la ventana. El token es
-- la sesion; viaja solo en el enlace que se envia por correo.
-- ------------------------------------------------------------
create or replace function public.onboarding_get(p_token text)
returns table (
  id uuid,
  nombre text,
  email text,
  cedula text,
  nacionalidad text,
  telefono text,
  fecha_nacimiento date,
  referido_por text,
  equipo text,
  equipo_verificacion text,
  entorno text,
  minute_email text,
  minute_password text,
  minute_created_at timestamptz,
  headmount_choice text,
  headmount_order text,
  headmount_paid boolean,
  oficina jsonb,
  estado text,
  creado_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  return query
  select l.id, l.nombre, l.email, l.cedula, l.nacionalidad, l.telefono,
         l.fecha_nacimiento, l.referido_por, l.equipo, l.equipo_verificacion,
         l.entorno, l.minute_email, l.minute_password, l.minute_created_at,
         l.headmount_choice, l.headmount_order, l.headmount_paid, l.oficina,
         l.estado, l.creado_at
  from public.onboarding_leads l
  where l.token = p_token;
end;
$$;

revoke all on function public.onboarding_get(text) from public, anon;
grant execute on function public.onboarding_get(text) to anon, authenticated;
