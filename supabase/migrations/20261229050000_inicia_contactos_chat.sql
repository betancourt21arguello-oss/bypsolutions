-- El navegador nunca recibe el directorio ni puede leer las solicitudes.
create table if not exists public.whatsapp_supervisor (
  nombre text,
  whatsapp numeric
);
alter table public.whatsapp_supervisor enable row level security;
revoke all on public.whatsapp_supervisor from public, anon, authenticated;
grant select, insert, update, delete on public.whatsapp_supervisor to service_role;

create table public.inicia_contactos_chat (
  id uuid primary key,
  nombre text not null check (char_length(nombre) between 2 and 100),
  telefono text not null check (telefono ~ '^\+[1-9][0-9]{7,14}$'),
  pregunta text not null check (char_length(pregunta) between 5 and 600),
  supervisor_whatsapp text check (supervisor_whatsapp ~ '^[1-9][0-9]{7,14}$'),
  creado_at timestamptz not null default now()
);
alter table public.inicia_contactos_chat enable row level security;
revoke all on public.inicia_contactos_chat from public, anon, authenticated;
grant select, insert, update, delete on public.inicia_contactos_chat to service_role;
create index inicia_contactos_chat_telefono_creado_idx on public.inicia_contactos_chat (telefono, creado_at);

create function public.inicia_contactar_asesor(p_id uuid, p_nombre text, p_telefono text, p_pregunta text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  contacto public.inicia_contactos_chat%rowtype;
  destino text;
begin
  -- Serializa altas concurrentes del mismo teléfono para aplicar el límite.
  perform pg_advisory_xact_lock(hashtextextended('inicia-contacto:' || p_telefono, 0));
  select * into contacto from public.inicia_contactos_chat where id = p_id;
  if not found then
    if (select count(*) from public.inicia_contactos_chat
        where telefono = p_telefono and creado_at > now() - interval '1 hour') >= 3 then
      return jsonb_build_object('estado', 'limite');
    end if;
    insert into public.inicia_contactos_chat(id, nombre, telefono, pregunta)
      values (p_id, p_nombre, p_telefono, p_pregunta)
      on conflict (id) do nothing;
    select * into contacto from public.inicia_contactos_chat where id = p_id for update;
  end if;

  if (contacto.nombre, contacto.telefono, contacto.pregunta) is distinct from (p_nombre, p_telefono, p_pregunta) then
    return jsonb_build_object('estado', 'conflicto');
  end if;

  destino := contacto.supervisor_whatsapp;
  if destino is null then
    -- Los números deben almacenarse con código de país en whatsapp_supervisor.
    select candidatos.numero into destino from (
      select distinct trunc(whatsapp)::text as numero
        from public.whatsapp_supervisor
        where whatsapp = trunc(whatsapp) and whatsapp::text ~ '^[1-9][0-9]{7,14}(\.0+)?$'
    ) candidatos order by random() limit 1;
    if destino is null then
      return jsonb_build_object('estado', 'pendiente');
    end if;
    update public.inicia_contactos_chat set supervisor_whatsapp = destino where id = p_id;
  end if;
  return jsonb_build_object('estado', 'asignado', 'whatsapp', destino);
end;
$$;
revoke all on function public.inicia_contactar_asesor(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.inicia_contactar_asesor(uuid, text, text, text) to service_role;
