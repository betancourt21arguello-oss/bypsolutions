-- Fix: recrear trigger sync_eod_to_rooster sin columnas que no existen en rooster_interno
drop trigger if exists trigger_sync_eod_to_rooster on public.eod_minute_residencial;
drop function if exists public.sync_eod_to_rooster();

-- Agregar unique constraint en rooster_interno.email si no existe
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conrelid = 'public.rooster_interno'::regclass
        and conname = 'rooster_interno_email_key'
    ) then
        alter table public.rooster_interno add constraint rooster_interno_email_key unique (email);
    end if;
end
$$;

create or replace function public.sync_eod_to_rooster()
returns trigger as $$
begin
    -- rooster_interno solo tiene columnas: email, nombre
    insert into public.rooster_interno (email, nombre)
    values (
        new.email_minute,
        (select nombre from public.equipo_empowerlink where email = new.email_minute limit 1)
    )
    on conflict (email) do update
    set
        nombre = coalesce(
            (select nombre from public.equipo_empowerlink where email = new.email_minute limit 1),
            excluded.nombre
        );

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
