-- Inicia confirma el código impreso antes de enviar la postulación.
-- Confirmar no crea una cuenta Minute ni activa al agente o su tier.
create or replace function public.onboarding_inicia_confirmar_compra(p_token text, p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.onboarding_leads;
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
begin
  select * into l from public.onboarding_leads where token = p_token for update;
  if not found or l.cedula is null or l.activado_at is not null
     or l.estado not in ('en_popup', 'cuenta_creada', 'headmount_pregunta') then
    return jsonb_build_object('ok', false, 'reason', 'sesion_invalida');
  end if;

  if l.headmount_codigo = v_codigo then
    return jsonb_build_object('ok', true);
  end if;
  if l.intentos_codigo >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'demasiados_intentos');
  end if;

  if l.headmount_codigo is null and v_codigo ~ '^[0-9A-F]{4}-[0-9A-F]{4}$' then
    update public.headmount_codigos
       set usado_at = now(), lead_id = l.id
     where codigo = v_codigo and usado_at is null;
    if found then
      update public.onboarding_leads
         set headmount_codigo = v_codigo, actualizado_at = now()
       where id = l.id;
      return jsonb_build_object('ok', true);
    end if;
  end if;

  update public.onboarding_leads set intentos_codigo = intentos_codigo + 1 where id = l.id;
  return jsonb_build_object('ok', false, 'reason', 'codigo_invalido');
end;
$$;

revoke all on function public.onboarding_inicia_confirmar_compra(text, text) from public, anon, authenticated;
grant execute on function public.onboarding_inicia_confirmar_compra(text, text) to service_role;

-- El supervisor puede completar la validación con el mismo código vinculado.
-- Para compras anteriores se conserva la validación de un código aún sin usar.
create or replace function public.onboarding_validar_codigo_equipo(p_lead_id uuid, p_codigo text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_codigo text := upper(btrim(coalesce(p_codigo, '')));
  l public.onboarding_leads;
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

  if l.headmount_codigo is null then
    update public.headmount_codigos set usado_at = now(), lead_id = l.id
     where codigo = v_codigo and usado_at is null;
  else
    perform 1 from public.headmount_codigos
     where codigo = v_codigo and codigo = l.headmount_codigo and lead_id = l.id and usado_at is not null;
  end if;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'codigo_invalido');
  end if;

  update public.onboarding_leads
     set headmount_codigo = v_codigo, headmount_paid = true, activado_at = now(), actualizado_at = now()
   where id = l.id;
  return jsonb_build_object('ok', true, 'reason', 'activado', 'codigo', v_codigo);
end;
$$;
