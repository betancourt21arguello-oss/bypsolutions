-- ============================================================================
-- Oferta Laboral (/ingreso) — acuerdos de contratación inicial firmados.
--
-- El formulario público https://bypsolutionsbpo.com/ingreso pre-llena los datos
-- del agente desde la Google Sheet de reclutamiento (parámetro ?reclutador=),
-- pide cédula, dirección, método de pago y firma, y guarda el acuerdo en esta
-- tabla mediante un INSERT anónimo (la página no tiene login).
--
-- Idempotente: se puede ejecutar varias veces sin error.
-- ============================================================================

create table if not exists public.agentes_activos_bpo (
  id uuid primary key default gen_random_uuid(),

  -- Folio generado en el navegador (llave natural que el agente ve en pantalla).
  folio text not null,

  -- Datos de la oferta (pre-llenados desde la hoja, editables por el agente).
  nombre text,
  nombre_completo text not null,
  cargo text not null,
  salario text not null,
  fecha_inicio text not null,
  frecuencia_pago text not null,

  -- Datos personales que aporta el agente.
  cedula text not null,
  direccion text not null,

  -- Método de pago.
  metodo_pago text not null,
  binance_id text,
  usdt_wallet text,
  pm_celular text,
  pm_banco text,
  pm_cedula text,

  -- Firma (data URL PNG) y aceptación de la cláusula.
  firma_data_url text not null,
  acepto_terminos boolean not null default false,

  -- Trazabilidad del origen.
  reclutador_param text,
  sheet_row integer,
  fuente text not null default 'ingreso',
  user_agent text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- El folio es único: permite consultar/exportar el acuerdo sin ambigüedad.
create unique index if not exists agentes_activos_bpo_folio_key
  on public.agentes_activos_bpo (folio);
create index if not exists agentes_activos_bpo_cedula_idx
  on public.agentes_activos_bpo (cedula);
create index if not exists agentes_activos_bpo_nombre_idx
  on public.agentes_activos_bpo (nombre);
create index if not exists agentes_activos_bpo_reclutador_idx
  on public.agentes_activos_bpo (reclutador_param);
create index if not exists agentes_activos_bpo_created_at_idx
  on public.agentes_activos_bpo (created_at desc);

-- ----------------------------------------------------------------------------
-- Reglas de integridad
-- ----------------------------------------------------------------------------

-- La cláusula es obligatoria: un acuerdo sin aceptación no es válido.
alter table public.agentes_activos_bpo
  drop constraint if exists agentes_activos_bpo_acepto_check;
alter table public.agentes_activos_bpo
  add constraint agentes_activos_bpo_acepto_check check (acepto_terminos is true);

-- Solo los tres canales de pago que ofrece la página y cada uno con sus datos.
alter table public.agentes_activos_bpo
  drop constraint if exists agentes_activos_bpo_metodo_pago_check;
alter table public.agentes_activos_bpo
  add constraint agentes_activos_bpo_metodo_pago_check
  check (
    (metodo_pago = 'binance' and coalesce(nullif(btrim(binance_id), ''), '') <> '')
    or (metodo_pago = 'usdt' and coalesce(nullif(btrim(usdt_wallet), ''), '') <> '')
    or (
      metodo_pago = 'pago_movil'
      and coalesce(nullif(btrim(pm_celular), ''), '') <> ''
      and coalesce(nullif(btrim(pm_banco), ''), '') <> ''
      and coalesce(nullif(btrim(pm_cedula), ''), '') <> ''
    )
  );

-- La firma viaja embebida como data URL PNG (nunca una ruta externa).
alter table public.agentes_activos_bpo
  drop constraint if exists agentes_activos_bpo_firma_check;
alter table public.agentes_activos_bpo
  add constraint agentes_activos_bpo_firma_check
  check (firma_data_url like 'data:image/%');

-- ----------------------------------------------------------------------------
-- updated_at automático
-- ----------------------------------------------------------------------------
create or replace function public.set_agentes_activos_bpo_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_agentes_activos_bpo_updated_at on public.agentes_activos_bpo;
create trigger trg_agentes_activos_bpo_updated_at
  before update on public.agentes_activos_bpo
  for each row execute function public.set_agentes_activos_bpo_updated_at();

-- ----------------------------------------------------------------------------
-- RLS y permisos
--
-- El formulario es público y no tiene login: solo puede INSERTAR. La lectura de
-- datos personales (cédula, dirección, firma) queda reservada al personal de ByP
-- Solutions (tabla recruiters con rol admin/recruiter), nunca a los candidatos
-- autenticados de AITrainer.
-- ----------------------------------------------------------------------------
alter table public.agentes_activos_bpo enable row level security;

drop policy if exists "agentes_activos_bpo_insert_public" on public.agentes_activos_bpo;
create policy "agentes_activos_bpo_insert_public"
  on public.agentes_activos_bpo
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "agentes_activos_bpo_read_staff" on public.agentes_activos_bpo;
create policy "agentes_activos_bpo_read_staff"
  on public.agentes_activos_bpo
  for select
  to authenticated
  using (
    exists (
      select 1 from public.recruiters r
      where r.id = auth.uid() and r.role in ('admin', 'recruiter')
    )
  );

drop policy if exists "agentes_activos_bpo_update_staff" on public.agentes_activos_bpo;
create policy "agentes_activos_bpo_update_staff"
  on public.agentes_activos_bpo
  for update
  to authenticated
  using (
    exists (
      select 1 from public.recruiters r
      where r.id = auth.uid() and r.role in ('admin', 'recruiter')
    )
  )
  with check (
    exists (
      select 1 from public.recruiters r
      where r.id = auth.uid() and r.role in ('admin', 'recruiter')
    )
  );

drop policy if exists "agentes_activos_bpo_delete_admin" on public.agentes_activos_bpo;
create policy "agentes_activos_bpo_delete_admin"
  on public.agentes_activos_bpo
  for delete
  to authenticated
  using (
    exists (select 1 from public.recruiters r where r.id = auth.uid() and r.role = 'admin')
  );

grant insert on table public.agentes_activos_bpo to anon, authenticated;
grant select, update, delete on table public.agentes_activos_bpo to authenticated;
grant all on table public.agentes_activos_bpo to service_role;

comment on table public.agentes_activos_bpo is
  'Acuerdos de contratación inicial (Oferta Laboral) firmados en bypsolutionsbpo.com/ingreso.';
comment on column public.agentes_activos_bpo.folio is
  'Folio generado en el navegador y mostrado al agente (ej. BYP-20260917-AB12CDXYZQ).';
comment on column public.agentes_activos_bpo.firma_data_url is
  'Firma del agente como data URL PNG (canvas del navegador).';
comment on column public.agentes_activos_bpo.reclutador_param is
  'Valor del parámetro ?reclutador= del enlace compartido (columna A de la hoja).';
