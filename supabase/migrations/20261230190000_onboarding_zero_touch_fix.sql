-- ============================================================================
-- Onboarding · ruteo zero-touch (correcciones 1, 2 y 3 de la auditoría 30-dic).
--
--  1) Compra con código: onboarding_activar_headmount deja el lead en 'aprobado'.
--     onboarding_submit ya no lo rechaza: cierra el caso zero-touch (estado 'activo').
--  2) Pool de supervisores: solo 'comodato' y 'compra SIN código validado'.
--  3) Propio: cierre zero-touch directo (ya no queda en 'revision' sin dueño).
--
-- Nuevo helper _onboarding_zero_touch(lead): activa el lead igual que
-- onboarding_activar_tier, sin supervisor. Requiere cuenta Minute creada.
-- Tier por defecto 0 (Academia) si el lead no tiene tier.
--
-- Comodato sigue igual: revision -> pool -> supervisor (onboarding_decidir).
-- Sin cambios de tablas, RLS ni permisos de tabla.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper interno: activación zero-touch. No es invocable desde el cliente.
-- ----------------------------------------------------------------------------
create or replace function public._onboarding_zero_touch(p_lead_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.onboarding_leads%rowtype;
begin
  select * into l from public.onboarding_leads where id = p_lead_id for update;
  if not found then
    raise exception 'lead no encontrado';
  end if;
  if l.minute_created_at is null then
    raise exception 'cuenta_no_creada';
  end if;

  update public.onboarding_leads
     set tier = coalesce(tier, 0),
         estado = 'activo',
         equipo_activado_at = coalesce(equipo_activado_at, now()),
         activado_por = coalesce(activado_por, 'zero-touch'),
         actualizado_at = now()
   where id = p_lead_id;

  insert into public.rooster_interno (email, nombre)
  values (lower(btrim(l.email)), l.nombre)
  on conflict (email) do update set nombre = excluded.nombre;
end;
$$;

revoke all on function public._onboarding_zero_touch(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1 + 3) Envío final del headmount. CREATE OR REPLACE conserva los privilegios
-- existentes de onboarding_submit (no se cambian grants).
-- ----------------------------------------------------------------------------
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
  v_lead public.onboarding_leads%rowtype;
begin
  if p_headmount_choice not in ('propio', 'comprar', 'comodato') then
    raise exception 'seleccion de headmount invalida';
  end if;

  select * into v_lead from public.onboarding_leads where token = p_token for update;
  if not found then
    raise exception 'lead no encontrado o estado invalido';
  end if;

  -- Reintentos: ya cerrado zero-touch, o ya en revisión (pool).
  if v_lead.estado = 'activo' and v_lead.headmount_choice = p_headmount_choice then
    return v_lead.id;
  end if;
  if v_lead.estado = 'revision' then
    return v_lead.id;
  end if;

  -- 1) Compra con código validado: onboarding_activar_headmount dejó 'aprobado'.
  if v_lead.headmount_codigo is not null then
    if p_headmount_choice <> 'comprar' then
      raise exception 'el codigo ya fue validado: la solicitud debe ser compra';
    end if;
    if v_lead.estado <> 'aprobado' then
      raise exception 'lead no encontrado o estado invalido';
    end if;
    perform public._onboarding_zero_touch(v_lead.id);
    return v_lead.id;
  end if;

  if v_lead.estado not in ('en_popup', 'cuenta_creada', 'headmount_pregunta') then
    raise exception 'lead no encontrado o estado invalido';
  end if;

  update public.onboarding_leads
     set headmount_choice = p_headmount_choice,
         headmount_order = nullif(btrim(coalesce(p_headmount_order, '')), ''),
         headmount_paid = coalesce(p_headmount_paid, false),
         oficina = p_oficina,
         contrato_hash = nullif(btrim(coalesce(p_contrato_hash, '')), ''),
         contrato_firmado_at = p_contrato_firmado_at,
         actualizado_at = now()
   where id = v_lead.id;

  if p_headmount_choice = 'propio' then
    -- 3) Propio: zero-touch directo. Si falta la cuenta Minute, la transacción se revierte.
    perform public._onboarding_zero_touch(v_lead.id);
  else
    -- Comodato y compra sin código: pool de supervisor.
    update public.onboarding_leads
       set estado = 'revision', actualizado_at = now()
     where id = v_lead.id;
  end if;

  return v_lead.id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2) Pool de supervisores: comodato + compra SIN código validado.
-- ----------------------------------------------------------------------------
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
    and (
      l.headmount_choice = 'comodato'
      or (l.headmount_choice = 'comprar' and l.headmount_codigo is null)
    )
    and l.estado in ('revision', 'aprobado', 'rechazado')
  order by (l.supervisor_id is null) desc, l.creado_at desc;
$$;

