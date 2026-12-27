-- ============================================================
-- Activacion de headmount por codigo impreso
-- ------------------------------------------------------------
-- El agente compra el headmount en Mercado Libre (sin API: solo se abre la
-- publicacion). Cuando recibe el headmount, ingresa el codigo impreso en el
-- registro. Cada codigo sirve UNA sola vez.
-- ============================================================

alter table public.onboarding_leads
  add column if not exists intentos_codigo integer not null default 0,
  add column if not exists headmount_codigo text,
  add column if not exists activado_at timestamptz;

create table if not exists public.headmount_codigos (
  codigo text primary key,
  creado_at timestamptz not null default now(),
  usado_at timestamptz,
  lead_id uuid references public.onboarding_leads (id) on delete set null,
  constraint headmount_codigos_formato check (codigo ~ '^[0-9A-F]{4}-[0-9A-F]{4}$'),
  constraint headmount_codigos_uso check (usado_at is null or lead_id is not null)
);

alter table public.headmount_codigos enable row level security;

-- Sin policies: solo service_role y las RPC SECURITY DEFINER.
revoke all on public.headmount_codigos from anon, authenticated;

-- 1000 codigos unicos (XXXX-XXXX, hexadecimal, generados con gen_random_uuid).
do $$
declare
  nuevo text;
  creados int := 0;
begin
  while creados < 1000 loop
    nuevo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4))
          || '-'
          || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
    insert into public.headmount_codigos (codigo) values (nuevo)
    on conflict (codigo) do nothing;
    if found then
      creados := creados + 1;
    end if;
  end loop;
end $$;

-- ------------------------------------------------------------
-- Activar el headmount con el codigo impreso.
-- Devuelve { ok, reason }. Bloquea el lead y el codigo para evitar que dos
-- intentos simultaneos usen el mismo codigo. Maximo 10 intentos fallidos por lead.
-- ------------------------------------------------------------
create or replace function public.onboarding_activar_headmount(
  p_token text,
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
  select * into l
  from public.onboarding_leads
  where token = p_token
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'token_invalido');
  end if;

  if l.minute_created_at is null then
    return jsonb_build_object('ok', false, 'reason', 'cuenta_no_creada');
  end if;

  if l.activado_at is not null then
    return jsonb_build_object('ok', true, 'reason', 'ya_activado', 'codigo', l.headmount_codigo);
  end if;

  if l.estado in ('revision', 'rechazado', 'eliminado') then
    return jsonb_build_object('ok', false, 'reason', 'solicitud_en_proceso');
  end if;

  if l.intentos_codigo >= 10 then
    return jsonb_build_object('ok', false, 'reason', 'demasiados_intentos');
  end if;

  if v_codigo !~ '^[0-9A-F]{4}-[0-9A-F]{4}$' then
    update public.onboarding_leads
    set intentos_codigo = intentos_codigo + 1, actualizado_at = now()
    where id = l.id;
    return jsonb_build_object('ok', false, 'reason', 'codigo_invalido');
  end if;

  update public.headmount_codigos
  set usado_at = now(), lead_id = l.id
  where codigo = v_codigo and usado_at is null
  returning * into v_row;

  if not found then
    update public.onboarding_leads
    set intentos_codigo = intentos_codigo + 1, actualizado_at = now()
    where id = l.id;
    return jsonb_build_object('ok', false, 'reason', 'codigo_invalido');
  end if;

  update public.onboarding_leads
  set headmount_choice = 'comprar',
      headmount_codigo = v_codigo,
      headmount_paid = true,
      activado_at = now(),
      estado = case when estado in ('en_popup', 'cuenta_creada', 'headmount_pregunta')
                    then 'aprobado' else estado end,
      actualizado_at = now()
  where id = l.id;

  return jsonb_build_object('ok', true, 'reason', 'activado', 'codigo', v_codigo);
end;
$$;

revoke all on function public.onboarding_activar_headmount(text, text) from public;
grant execute on function public.onboarding_activar_headmount(text, text) to anon, authenticated;
