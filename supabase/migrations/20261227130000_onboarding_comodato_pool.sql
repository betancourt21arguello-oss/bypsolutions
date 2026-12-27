-- ============================================================
-- Pool de comodato: solicitudes de headmount en comodato que los supervisores
-- toman del pool, entrevistan y aprueban (envio) o descartan.
-- ------------------------------------------------------------
-- Estados usados:
--   revision (sin supervisor)  -> Pool
--   revision (con supervisor)  -> Onboarding (en entrevista)
--   aprobado                   -> Aprobado con modo de envio
--   rechazado                  -> Descartado
-- Las cuentas activadas con codigo impreso quedan en 'aprobado' sin pasar por
-- el pool (flujo zero-touch) y no aparecen aqui (headmount_choice = 'comprar').
-- ============================================================

alter table public.onboarding_leads
  add column if not exists shipping_mode text
    check (shipping_mode in ('cobro_destino', 'envio_pagado')),
  add column if not exists decidido_at timestamptz,
  add column if not exists decidido_por text;

drop function if exists public.onboarding_pool();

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
    and l.headmount_choice = 'comodato'
    and l.estado in ('revision', 'aprobado', 'rechazado')
  order by (l.supervisor_id is null) desc, l.contrato_firmado_at desc nulls last;
$$;

revoke all on function public.onboarding_pool() from public, anon;
grant execute on function public.onboarding_pool() to authenticated;

-- ------------------------------------------------------------
-- Decision del supervisor sobre una solicitud de comodato.
--   p_accion = 'aprobar'   -> requiere p_shipping (cobro_destino | envio_pagado)
--   p_accion = 'descartar'
-- Solo el supervisor que la tomo (o admin) puede decidir.
-- ------------------------------------------------------------
create or replace function public.onboarding_decidir(
  p_lead_id uuid,
  p_accion text,
  p_shipping text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_es_admin boolean;
  l public.onboarding_leads;
begin
  if not public.onboarding_es_equipo(auth.uid()) then
    raise exception 'no autorizado';
  end if;

  select exists (
    select 1 from public.recruiters r
    where r.id = auth.uid()
      and r.role in ('admin', 'super_admin', 'director', 'gerente')
  ) into v_es_admin;

  select * into l
  from public.onboarding_leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'lead no encontrado';
  end if;

  if l.headmount_choice is distinct from 'comodato' then
    raise exception 'la solicitud no es de comodato';
  end if;

  if l.supervisor_id is null then
    raise exception 'primero toma la solicitud del pool';
  end if;

  if l.supervisor_id <> v_uid and not v_es_admin then
    raise exception 'la solicitud esta asignada a otro supervisor';
  end if;

  if p_accion = 'aprobar' then
    if p_shipping not in ('cobro_destino', 'envio_pagado') then
      raise exception 'modo de envio invalido';
    end if;
    update public.onboarding_leads
    set estado = 'aprobado',
        shipping_mode = p_shipping,
        decidido_at = now(),
        decidido_por = v_uid,
        actualizado_at = now()
    where id = p_lead_id;
    return jsonb_build_object('ok', true, 'estado', 'aprobado');
  elsif p_accion = 'descartar' then
    update public.onboarding_leads
    set estado = 'rechazado',
        shipping_mode = null,
        decidido_at = now(),
        decidido_por = v_uid,
        actualizado_at = now()
    where id = p_lead_id;
    return jsonb_build_object('ok', true, 'estado', 'rechazado');
  end if;

  raise exception 'accion invalida';
end;
$$;

revoke all on function public.onboarding_decidir(uuid, text, text) from public, anon;
grant execute on function public.onboarding_decidir(uuid, text, text) to authenticated;
