-- ============================================================
-- Fase 3c · Contraseñas de Minute en Vault + sincronización con rooster_interno
-- ------------------------------------------------------------
-- 1) La clave de Minute de cada lead se guarda en Supabase Vault (cifrada);
--    onboarding_leads guarda solo el id del secreto. Las funciones que la
--    leen la descifran dentro de SECURITY DEFINER; ningún rol la lee directo.
-- 2) Al activar a un agente se registra en public.rooster_interno (email, nombre).
--    La tabla ya existe con esas columnas; el create es solo de referencia.
-- ============================================================

create table if not exists public.rooster_interno (
  email text null,
  nombre text null,
  constraint rooster_interno_email_key unique (email)
) tablespace pg_default;

alter table public.onboarding_leads
  add column if not exists minute_password_secret_id uuid;

-- ------------------------------------------------------------
-- Helpers de Vault (no expuestos a anon/authenticated)
-- ------------------------------------------------------------
create or replace function public._onboarding_guardar_clave(p_lead_id uuid, p_clave text)
returns void
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_clave text := nullif(p_clave, '');
  v_secret uuid;
begin
  if v_clave is null then
    return;
  end if;

  select l.minute_password_secret_id into v_secret
  from public.onboarding_leads l
  where l.id = p_lead_id;

  if v_secret is null then
    v_secret := vault.create_secret(
      v_clave,
      'onboarding_minute_' || p_lead_id::text,
      'Clave de Minute del lead de onboarding'
    );
    update public.onboarding_leads
       set minute_password_secret_id = v_secret, minute_password = null
     where id = p_lead_id;
  else
    perform vault.update_secret(v_secret, v_clave);
    update public.onboarding_leads set minute_password = null where id = p_lead_id;
  end if;
end;
$$;

revoke all on function public._onboarding_guardar_clave(uuid, text) from public, anon, authenticated;

create or replace function public._onboarding_leer_clave(p_lead_id uuid)
returns text
language sql
stable
security definer
set search_path = public, vault
as $$
  select coalesce(
    (
      select ds.decrypted_secret
      from public.onboarding_leads l
      join vault.decrypted_secrets ds on ds.id = l.minute_password_secret_id
      where l.id = p_lead_id
    ),
    (select l.minute_password from public.onboarding_leads l where l.id = p_lead_id)
  );
$$;

revoke all on function public._onboarding_leer_clave(uuid) from public, anon, authenticated;

-- Migrar las claves en texto plano que ya existen.
do $$
declare
  r record;
begin
  for r in
    select id, minute_password
    from public.onboarding_leads
    where minute_password is not null
      and minute_password_secret_id is null
  loop
    perform public._onboarding_guardar_clave(r.id, r.minute_password);
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- Guardar paso: la clave de Minute va a Vault.
-- ------------------------------------------------------------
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
         paso = p_paso,
         actualizado_at = now()
   WHERE l.id = v_row.id
   RETURNING * INTO v_row;

  PERFORM public._onboarding_guardar_clave(v_row.id, p_datos->>'minutePassword');

  RETURN jsonb_build_object('ok', true, 'paso', v_row.paso, 'estado', v_row.estado);
END;
$$;

-- ------------------------------------------------------------
-- Lecturas: misma firma que antes, la clave sale de Vault.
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
  paso text,
  creado_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
BEGIN
  RETURN QUERY
  SELECT l.id, l.nombre, l.email, l.cedula, l.nacionalidad, l.telefono,
         l.fecha_nacimiento, l.referido_por, l.equipo, l.equipo_verificacion,
         l.entorno, l.minute_email, public._onboarding_leer_clave(l.id), l.minute_created_at,
         l.headmount_choice, l.headmount_order, l.headmount_paid, l.oficina,
         l.estado, l.paso, l.creado_at
  FROM public.onboarding_leads l
  WHERE l.token = p_token;
END;
$$;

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

  select * into l from public.onboarding_leads where id = p_lead_id;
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

  return query
  select l.minute_email, public._onboarding_leer_clave(l.id), l.minute_created_at
  where l.minute_email is not null;
end;
$$;

create or replace function public.onboarding_clave_agente(p_lead_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.onboarding_puede_gestionar(p_lead_id) then
    raise exception 'no autorizado';
  end if;
  return public._onboarding_leer_clave(p_lead_id);
end;
$$;

revoke all on function public.onboarding_clave_agente(uuid) from public, anon;
grant execute on function public.onboarding_clave_agente(uuid) to authenticated;

-- ------------------------------------------------------------
-- Escrituras desde Minute / portal.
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
declare
  v_id uuid;
begin
  select id into v_id from public.onboarding_leads where token = p_token;
  if v_id is null then
    return;
  end if;

  update public.onboarding_leads
     set minute_email = lower(btrim(p_minute_email)),
         minute_created_at = now(),
         minute_error = null,
         estado = 'headmount_pregunta',
         actualizado_at = now()
   where id = v_id
     and (minute_created_at is null or minute_password_secret_id is null);

  if not found then
    update public.onboarding_leads
       set estado = 'headmount_pregunta', actualizado_at = now()
     where id = v_id;
  end if;

  if (select minute_password_secret_id from public.onboarding_leads where id = v_id) is null then
    perform public._onboarding_guardar_clave(v_id, p_minute_password);
  end if;
end;
$$;

revoke all on function public.onboarding_save_minute(text, text, text, text) from public, anon;
grant execute on function public.onboarding_save_minute(text, text, text, text) to anon, authenticated, service_role;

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
         minute_org = nullif(btrim(coalesce(p_org, '')), ''),
         minute_created_at = coalesce(minute_created_at, now()),
         minute_error = null,
         actualizado_at = now()
   where id = p_lead_id;
  if not found then
    raise exception 'lead no encontrado';
  end if;

  perform public._onboarding_guardar_clave(p_lead_id, p_password);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.onboarding_registrar_minute(uuid, text, text, text) from public, anon;
grant execute on function public.onboarding_registrar_minute(uuid, text, text, text) to authenticated;

-- ------------------------------------------------------------
-- Activar: asigna tier, pasa a Mi equipo y registra al agente en rooster_interno.
-- ------------------------------------------------------------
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

  insert into public.rooster_interno (email, nombre)
  values (lower(btrim(l.email)), l.nombre)
  on conflict (email) do update set nombre = excluded.nombre;

  return jsonb_build_object('ok', true, 'estado', 'activo');
end;
$$;

revoke all on function public.onboarding_activar_tier(uuid, smallint) from public, anon;
grant execute on function public.onboarding_activar_tier(uuid, smallint) to authenticated;

-- ------------------------------------------------------------
-- Tomar del pool: la versión anterior tenía un conflicto de nombres
-- (la columna de salida `id` contra la columna `id` de la tabla).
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
  from public.onboarding_leads ol
  where ol.id = p_lead_id
  for update;

  if not found then
    raise exception 'lead no encontrado';
  end if;

  if l.supervisor_id is not null and l.supervisor_id <> v_uid then
    raise exception 'lead ya asignado a otro supervisor';
  end if;

  update public.onboarding_leads ol
     set supervisor_id = v_uid,
         tomado_por = v_uid,
         tomado_at = now(),
         actualizado_at = now()
   where ol.id = p_lead_id;

  return query select l.id, v_uid, now()::timestamptz;
end;
$$;

revoke all on function public.onboarding_tomar(uuid) from public, anon;
grant execute on function public.onboarding_tomar(uuid) to authenticated;