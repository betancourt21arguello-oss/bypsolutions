-- ============================================================================
-- Quiz "Entrena la IA" · bloqueo de leads duplicados
--
-- Regla: una misma persona no puede enviar el quiz dos veces. Se bloquea si
-- coincide CUALQUIERA de estos datos:
--   · correo electrónico (sin distinguir mayúsculas/espacios)
--   · cédula (V/E + dígitos, sin espacios)
--   · WhatsApp (comparando los últimos 10 dígitos, tolera +58 / 0 iniciales)
--
-- La tabla ya tenía duplicados históricos, así que NO se pueden crear índices
-- únicos globales sin borrar datos. Estrategia:
--   1) RPC para que el navegador avise antes de enviar (solo booleanos, sin PII).
--   2) Trigger BEFORE INSERT que bloquea duplicados contra TODA la tabla.
--   3) Índices únicos parciales para las filas nuevas (protección ante carreras).
--
-- Idempotente. Aplicar antes de desplegar el quiz.
-- ============================================================================

-- 1) Comprobación previa desde el navegador (anon-safe) ----------------------
create or replace function public.check_quiz_duplicates(
  p_email text,
  p_id_number text,
  p_whatsapp text
)
returns table (
  email_taken boolean,
  id_number_taken boolean,
  whatsapp_taken boolean
)
language sql
security definer
set search_path = public
as $$
  select
    exists (
      select 1
      from public."formulario-aitrainer"
      where btrim(coalesce(p_email, '')) <> ''
        and lower(btrim(email)) = lower(btrim(p_email))
    ) as email_taken,
    exists (
      select 1
      from public."formulario-aitrainer"
      where btrim(coalesce(p_id_number, '')) <> ''
        and upper(regexp_replace(coalesce(id_number, ''), '\s', '', 'g')) =
            upper(regexp_replace(coalesce(p_id_number, ''), '\s', '', 'g'))
    ) as id_number_taken,
    exists (
      select 1
      from public."formulario-aitrainer"
      where length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) >= 10
        and right(regexp_replace(coalesce(whatsapp, ''), '\D', '', 'g'), 10) =
            right(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'), 10)
    ) as whatsapp_taken;
$$;

revoke all on function public.check_quiz_duplicates(text, text, text) from public;
grant execute on function public.check_quiz_duplicates(text, text, text) to anon;
grant execute on function public.check_quiz_duplicates(text, text, text) to authenticated;

comment on function public.check_quiz_duplicates(text, text, text) is
  'Devuelve qué dato (correo/cédula/WhatsApp) ya existe en el proceso. No expone PII.';

-- 2) Trigger: última barrera contra duplicados -------------------------------
create or replace function public.prevent_duplicate_quiz_lead()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_id    text := upper(regexp_replace(coalesce(new.id_number, ''), '\s', '', 'g'));
  v_phone text := right(regexp_replace(coalesce(new.whatsapp, ''), '\D', '', 'g'), 10);
begin
  -- Solo aplica al quiz. Otros orígenes/importaciones no se ven afectados.
  if coalesce(new.origen, '') <> 'quiz-aitrainer' then
    return new;
  end if;

  if v_email <> '' and exists (
    select 1 from public."formulario-aitrainer"
    where lower(btrim(email)) = v_email
  ) then
    raise exception 'duplicate_email'
      using errcode = '23505',
            detail = 'email_already_registered';
  end if;

  if v_id <> '' and exists (
    select 1 from public."formulario-aitrainer"
    where upper(regexp_replace(coalesce(id_number, ''), '\s', '', 'g')) = v_id
  ) then
    raise exception 'duplicate_id_number'
      using errcode = '23505',
            detail = 'id_number_already_registered';
  end if;

  if length(v_phone) >= 10 and exists (
    select 1 from public."formulario-aitrainer"
    where right(regexp_replace(coalesce(whatsapp, ''), '\D', '', 'g'), 10) = v_phone
  ) then
    raise exception 'duplicate_whatsapp'
      using errcode = '23505',
            detail = 'whatsapp_already_registered';
  end if;

  return new;
end;
$$;

drop trigger if exists prevent_duplicate_quiz_lead on public."formulario-aitrainer";
create trigger prevent_duplicate_quiz_lead
  before insert on public."formulario-aitrainer"
  for each row
  execute function public.prevent_duplicate_quiz_lead();

-- 3) Índices únicos parciales para las filas nuevas --------------------------
-- El corte deja fuera los duplicados históricos (máx. created_at = 01:00 UTC).
-- A partir de aquí, dos inserts concurrentes con el mismo dato no pueden pasar.
create unique index if not exists formulario_aitrainer_email_quiz_unique
  on public."formulario-aitrainer" (lower(btrim(email)))
  where origen = 'quiz-aitrainer'
    and email is not null
    and btrim(email) <> ''
    and created_at >= '2026-11-07T01:11:00Z';

create unique index if not exists formulario_aitrainer_id_number_quiz_unique
  on public."formulario-aitrainer" (upper(regexp_replace(coalesce(id_number, ''), '\s', '', 'g')))
  where origen = 'quiz-aitrainer'
    and id_number is not null
    and btrim(id_number) <> ''
    and created_at >= '2026-11-07T01:11:00Z';

create unique index if not exists formulario_aitrainer_whatsapp_quiz_unique
  on public."formulario-aitrainer" (right(regexp_replace(coalesce(whatsapp, ''), '\D', '', 'g'), 10))
  where origen = 'quiz-aitrainer'
    and whatsapp is not null
    and btrim(whatsapp) <> ''
    and created_at >= '2026-11-07T01:11:00Z';

-- ============================================================================
-- Verificación rápida (opcional):
--   select * from public.check_quiz_duplicates('correo@ejemplo.com', 'V12345678', '+584121234567');
-- ============================================================================
