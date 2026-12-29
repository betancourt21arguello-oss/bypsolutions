begin;

-- Los registros de prueba y los cambios al directorio no se conservan.
delete from public.whatsapp_supervisor;

do $$
declare
  solicitud uuid := gen_random_uuid();
  respuesta jsonb;
  telefono text := '+12025550123';
begin
  if has_table_privilege('anon', 'public.inicia_contactos_chat', 'select,insert') or
     has_function_privilege('anon', 'public.inicia_contactar_asesor(uuid,text,text,text)', 'execute') or
     has_table_privilege('anon', 'public.whatsapp_supervisor', 'select') then
    raise exception 'Las solicitudes y el directorio no deben estar expuestos a anon';
  end if;

  respuesta := public.inicia_contactar_asesor(solicitud, 'Consulta de prueba', telefono, '¿Cómo se revisan los clips?');
  if respuesta is distinct from '{"estado":"pendiente"}'::jsonb then
    raise exception 'La consulta debe quedar pendiente si no hay supervisor';
  end if;

  insert into public.whatsapp_supervisor(nombre, whatsapp) values ('Asesor de prueba', 12025550124), ('No válido', 10);
  respuesta := public.inicia_contactar_asesor(solicitud, 'Consulta de prueba', telefono, '¿Cómo se revisan los clips?');
  if respuesta is distinct from '{"estado":"asignado","whatsapp":"12025550124"}'::jsonb then
    raise exception 'Debe asignarse el único número válido';
  end if;

  insert into public.whatsapp_supervisor(nombre, whatsapp) values ('Otro asesor de prueba', 12025550125);
  if public.inicia_contactar_asesor(solicitud, 'Consulta de prueba', telefono, '¿Cómo se revisan los clips?') is distinct from respuesta then
    raise exception 'El reintento debe mantener la asignación';
  end if;
  if public.inicia_contactar_asesor(solicitud, 'Consulta de prueba', telefono, 'Otra pregunta') is distinct from '{"estado":"conflicto"}'::jsonb then
    raise exception 'No debe reemplazarse una solicitud existente';
  end if;
  if (select count(*) from public.inicia_contactos_chat where id = solicitud and nombre = 'Consulta de prueba' and pregunta = '¿Cómo se revisan los clips?' and telefono = '+12025550123') <> 1 then
    raise exception 'La consulta debe conservar los datos originales';
  end if;
  perform public.inicia_contactar_asesor(gen_random_uuid(), 'Consulta de prueba', telefono, 'Consulta adicional');
  perform public.inicia_contactar_asesor(gen_random_uuid(), 'Consulta de prueba', telefono, 'Consulta adicional');
  if public.inicia_contactar_asesor(gen_random_uuid(), 'Consulta de prueba', telefono, 'Consulta adicional') is distinct from '{"estado":"limite"}'::jsonb then
    raise exception 'No debe aceptarse una cuarta solicitud por hora';
  end if;
end;
$$;

rollback;
