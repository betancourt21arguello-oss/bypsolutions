-- ============================================================================
-- Metas personales del operador para el panel EoD
-- ============================================================================
-- El flujo EoD autentica contra Minute (Firebase), no contra Supabase Auth,
-- por eso la tabla se indexa por email_minute y no por auth.users(id).
-- El Worker accede con service_role (bypasea RLS); no se expone a anon.

create table if not exists public.eod_metas_usuario (
    email_minute        text primary key,
    meta_diaria_horas   numeric(5,2) not null default 5.00,
    meta_semanal_horas  numeric(6,2) not null default 25.00,
    meta_mensual_horas  numeric(6,2) not null default 101.00,
    usar_meta_personal  boolean not null default false,
    updated_at          timestamptz not null default now(),
    constraint eod_metas_usuario_metas_positivas check (
        meta_diaria_horas > 0 and meta_semanal_horas > 0 and meta_mensual_horas > 0
    )
);

alter table public.eod_metas_usuario enable row level security;
revoke all on table public.eod_metas_usuario from anon, authenticated;

comment on table public.eod_metas_usuario is
    'Metas diaria/semanal/mensual personalizadas por agente Minute (panel EoD). Escritura solo desde el Worker con service_role.';
