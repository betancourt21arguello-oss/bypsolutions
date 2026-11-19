-- Tabla para registros diarios de End Of Day de agentes Minute
create table public.eod_minute_residencial (
    id uuid not null default gen_random_uuid() primary key,
    created_at timestamp with time zone not null default now(),
    fecha date not null default current_date,
    email_minute text not null,
    clave_minute text not null,
    minutos_grabados integer not null default 0,
    videos_subidos integer not null default 0,
    sesiones_grabadas integer not null default 0,
    tareas_distintas integer not null default 0,
    marcados_rechazados integer not null default 0,
    estado_aprobado_hoy text not null default 'pendiente',
    agente_nombre text null,
    agente_id uuid null,
    participante_id text null,
    supervisor text null,
    datos_qa jsonb null,
    unique (fecha, email_minute)
);

-- Indices
create index idx_eod_minute_residencial_fecha on public.eod_minute_residencial using btree (fecha);
create index idx_eod_minute_residencial_email on public.eod_minute_residencial using btree (email_minute);
create index idx_eod_minute_residencial_agente_id on public.eod_minute_residencial using btree (agente_id);

-- Trigger para actualizar rooster_interno automaticamente
create or replace function public.sync_eod_to_rooster()
returns trigger as $$
begin
    -- Actualizar o insertar en rooster_interno cuando se crea un registro EOD
    insert into public.rooster_interno (email, nombre, participante_id, agente_id, ultima_actividad)
    values (
        new.email_minute,
        (select nombre from public.equipo_empowerlink where email = new.email_minute limit 1),
        (select participante_id from public.equipo_empowerlink where email = new.email_minute limit 1),
        (select id from public.equipo_empowerlink where email = new.email_minute limit 1),
        now()
    )
    on conflict (email) do update
    set
        ultima_actividad = now(),
        nombre = coalesce(
            (select nombre from public.equipo_empowerlink where email = new.email_minute limit 1),
            excluded.nombre
        ),
        participante_id = coalesce(
            (select participante_id from public.equipo_empowerlink where email = new.email_minute limit 1),
            excluded.participante_id
        ),
        agente_id = coalesce(
            (select id from public.equipo_empowerlink where email = new.email_minute limit 1),
            excluded.agente_id
        );

    -- Rellenar datos del agente desde equipo_empowerlink
    new.agente_nombre := (select nombre from public.equipo_empowerlink where email = new.email_minute limit 1);
    new.agente_id := (select id from public.equipo_empowerlink where email = new.email_minute limit 1);
    new.participante_id := (select participante_id from public.equipo_empowerlink where email = new.email_minute limit 1);
    new.supervisor := (select supervisor from public.equipo_empowerlink where email = new.email_minute limit 1);

    return new;
end;
$$ language plpgsql;

create trigger trigger_sync_eod_to_rooster
before insert on public.eod_minute_residencial
for each row execute function public.sync_eod_to_rooster();

-- Permisos RLS
alter table public.eod_minute_residencial enable row level security;

create policy "Permitir insertar desde Cloudflare Functions" on public.eod_minute_residencial
for insert
to anon
with check (true);

create policy "Permitir lectura desde Cloudflare Functions" on public.eod_minute_residencial
for select
to anon
using (true);
