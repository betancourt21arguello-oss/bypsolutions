-- =====================================================================
--  Migración · Tabla especial: headmount_propio + unicidad de cedula/whatsapp
--  Pegar completo en Supabase → SQL Editor → Run. Idempotente (IF NOT EXISTS).
-- =====================================================================

-- ---------------------------------------------------------------------
--  Tabla especial: quienes ya tienen su propio headmount
-- ---------------------------------------------------------------------
create table if not exists public.headmount_propio (
  id            bigserial primary key,
  cedula        text not null,
  whatsapp      text not null,
  nombre        text,
  created_at    timestamptz default now() not null
);

alter table public.headmount_propio enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'headmount_propio_cedula_key' and conrelid = 'public.headmount_propio'::regclass
  ) then
    alter table public.headmount_propio
      add constraint headmount_propio_cedula_key unique (cedula);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'headmount_propio_whatsapp_key' and conrelid = 'public.headmount_propio'::regclass
  ) then
    alter table public.headmount_propio
      add constraint headmount_propio_whatsapp_key unique (whatsapp);
  end if;
end $$;

drop policy if exists "headmount_propio_insert_anon" on public.headmount_propio;
create policy "headmount_propio_insert_anon"
  on public.headmount_propio
  for insert
  to anon
  with check (true);

-- ---------------------------------------------------------------------
--  Unicidad en el formulario del quiz: no mas de un registro por cedula
--  ni por whatsapp en public."formulario-aitrainer"
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'formulario_aitrainer_id_number_key' and conrelid = 'public."formulario-aitrainer"'::regclass
  ) then
    alter table public."formulario-aitrainer"
      add constraint formulario_aitrainer_id_number_key unique (id_number);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'formulario_aitrainer_whatsapp_key' and conrelid = 'public."formulario-aitrainer"'::regclass
  ) then
    alter table public."formulario-aitrainer"
      add constraint formulario_aitrainer_whatsapp_key unique (whatsapp);
  end if;
end $$;

-- ---------------------------------------------------------------------
--  RPCs para que el formulario de apply lea el quiz (anon-safe, SECURITY DEFINER)
-- ---------------------------------------------------------------------
create or replace function public.get_quiz_lead_by_cedula(p_id_number text)
returns table (
  id text,
  nombre text,
  whatsapp text,
  email text,
  id_number text,
  entrega_headmount text,
  respuestas_quiz jsonb,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    id::text,
    nombre,
    whatsapp,
    email,
    id_number,
    entrega_headmount,
    respuestas_quiz,
    created_at
  from public."formulario-aitrainer"
  where id_number = p_id_number
  order by created_at desc
  limit 1;
$$;

create or replace function public.get_quiz_lead_by_whatsapp(p_whatsapp text)
returns table (
  id text,
  nombre text,
  whatsapp text,
  email text,
  id_number text,
  entrega_headmount text,
  respuestas_quiz jsonb,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    id::text,
    nombre,
    whatsapp,
    email,
    id_number,
    entrega_headmount,
    respuestas_quiz,
    created_at
  from public."formulario-aitrainer"
  where whatsapp = p_whatsapp
  order by created_at desc
  limit 1;
$$;

-- ---------------------------------------------------------------------
--  Permiso de ejecucion para anon en los RPCs
-- ---------------------------------------------------------------------
grant execute on function public.get_quiz_lead_by_cedula(text) to anon;
grant execute on function public.get_quiz_lead_by_whatsapp(text) to anon;

-- ---------------------------------------------------------------------
--  Documentacion de columnas
-- ---------------------------------------------------------------------
comment on table public.headmount_propio is 'Personas que ya tienen su propio headmount (opcion del quiz).';
comment on column public.headmount_propio.cedula is 'Cedula de identidad (V|E + digitos). Unica.';
comment on column public.headmount_propio.whatsapp is 'Numero de WhatsApp. Unico.';
comment on column public.headmount_propio.nombre is 'Nombre completo.';
comment on column public.headmount_propio.created_at is 'Fecha de registro.';
