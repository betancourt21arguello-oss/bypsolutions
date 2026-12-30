-- ============================================================================
-- Pruebas de ruteo de onboarding (correcciones 1, 2 y 3).
--  1) Compra con código validado: el envío final cierra zero-touch (sin error).
--  2) Pool de supervisores: solo comodato y compra SIN código validado.
--  3) Propio: cierra zero-touch directo (sin estado 'revision').
--
-- Ejecutar con execute_query (o psql). Es un único DO block: si una aserción
-- falla, la transacción completa se revierte. Al terminar limpia sus datos.
-- ============================================================================
do $test$
declare
  v_admin   uuid;
  v_code    text;
  v_a uuid; v_b uuid; v_c uuid; v_d uuid; v_e uuid;
  v_estado  text;
  v_tier    smallint;
  v_n       int;
  v_r       jsonb;
  v_id      uuid;
  v_msg     text;
begin
  select id into v_admin from public.recruiters where role in ('admin', 'super_admin') limit 1;
  select codigo into v_code from public.headmount_codigos where usado_at is null limit 1;
  if v_code is null then raise exception 'TEST: no hay codigos de headmount libres'; end if;

  -- Lead A: compra con código (flujo completo).
  insert into public.onboarding_leads (token, nombre, email, cedula, nacionalidad, estado, minute_created_at)
  values ('zt_test_a_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'ZT Test A', 'zt-test-a@example.com', 'V90000001', 'V', 'cuenta_creada', now())
  returning id into v_a;
  select token into v_msg from public.onboarding_leads where id = v_a;

  v_r := public.onboarding_activar_headmount(v_msg, v_code);
  if v_r->>'ok' <> 'true' then raise exception 'TEST A: activar_headmount fallo: %', v_r; end if;
  select estado into v_estado from public.onboarding_leads where id = v_a;
  if v_estado <> 'aprobado' then raise exception 'TEST A: esperaba aprobado tras codigo, obtuve %', v_estado; end if;

  v_id := public.onboarding_submit(v_msg, 'comprar', null, true, null, null, null);
  if v_id <> v_a then raise exception 'TEST A: submit devolvio otro id'; end if;
  select estado, tier into v_estado, v_tier from public.onboarding_leads where id = v_a;
  if v_estado <> 'activo' then raise exception 'TEST A: esperaba activo tras submit, obtuve %', v_estado; end if;
  if v_tier <> 0 then raise exception 'TEST A: tier esperado 0, obtuve %', v_tier; end if;

  -- Reintento idempotente.
  v_id := public.onboarding_submit(v_msg, 'comprar', null, true, null, null, null);
  if v_id <> v_a then raise exception 'TEST A: reintento devolvio otro id'; end if;

  -- Lead B: compra SIN código -> pool de supervisor.
  insert into public.onboarding_leads (token, nombre, email, cedula, nacionalidad, estado, minute_created_at)
  values ('zt_test_b_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'ZT Test B', 'zt-test-b@example.com', 'V90000002', 'V', 'headmount_pregunta', now())
  returning id, token into v_b, v_msg;
  v_id := public.onboarding_submit(v_msg, 'comprar', null, false, null, null, null);
  select estado into v_estado from public.onboarding_leads where id = v_b;
  if v_estado <> 'revision' then raise exception 'TEST B: compra sin codigo debe quedar en revision, obtuve %', v_estado; end if;

  -- Lead C: comodato -> pool de supervisor.
  insert into public.onboarding_leads (token, nombre, email, cedula, nacionalidad, estado, minute_created_at)
  values ('zt_test_c_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'ZT Test C', 'zt-test-c@example.com', 'V90000003', 'V', 'headmount_pregunta', now())
  returning id, token into v_c, v_msg;
  v_id := public.onboarding_submit(v_msg, 'comodato', null, false, null, 'hash-test', now());
  select estado into v_estado from public.onboarding_leads where id = v_c;
  if v_estado <> 'revision' then raise exception 'TEST C: comodato debe quedar en revision, obtuve %', v_estado; end if;

  -- Lead D: propio -> zero-touch directo (sin revision).
  insert into public.onboarding_leads (token, nombre, email, cedula, nacionalidad, estado, minute_created_at)
  values ('zt_test_d_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'ZT Test D', 'zt-test-d@example.com', 'V90000004', 'V', 'headmount_pregunta', now())
  returning id, token into v_d, v_msg;
  v_id := public.onboarding_submit(v_msg, 'propio', null, false, null, null, null);
  select estado, tier into v_estado, v_tier from public.onboarding_leads where id = v_d;
  if v_estado <> 'activo' then raise exception 'TEST D: propio debe quedar activo, obtuve %', v_estado; end if;
  if not exists (select 1 from public.rooster_interno where email = 'zt-test-d@example.com') then
    raise exception 'TEST D: propio activo debe aparecer en rooster_interno';
  end if;

  -- Lead E: propio SIN cuenta Minute -> error explicito y el lead no cambia.
  insert into public.onboarding_leads (token, nombre, email, cedula, nacionalidad, estado)
  values ('zt_test_e_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'ZT Test E', 'zt-test-e@example.com', 'V90000005', 'V', 'headmount_pregunta')
  returning id, token into v_e, v_msg;
  begin
    perform public.onboarding_submit(v_msg, 'propio', null, false, null, null, null);
    raise exception 'TEST E: propio sin cuenta debio fallar';
  exception when others then
    if sqlerrm not like '%cuenta_no_creada%' then raise; end if;
  end;
  select estado into v_estado from public.onboarding_leads where id = v_e;
  if v_estado <> 'headmount_pregunta' then raise exception 'TEST E: el lead no debe cambiar tras el error, obtuve %', v_estado; end if;

  -- Pool (requiere sesion de equipo para onboarding_es_equipo).
  if v_admin is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text, 'role', 'authenticated')::text, true);
    select count(*) into v_n from public.onboarding_pool() p where p.id = v_a;
    if v_n <> 0 then raise exception 'TEST 2a: compra con codigo NO debe estar en el pool'; end if;
    select count(*) into v_n from public.onboarding_pool() p where p.id = v_b;
    if v_n <> 1 then raise exception 'TEST 2b: compra sin codigo debe estar en el pool'; end if;
    select count(*) into v_n from public.onboarding_pool() p where p.id = v_c;
    if v_n <> 1 then raise exception 'TEST 2c: comodato debe estar en el pool'; end if;
    select count(*) into v_n from public.onboarding_pool() p where p.id = v_d;
    if v_n <> 0 then raise exception 'TEST 2d: propio NO debe estar en el pool'; end if;
    perform set_config('request.jwt.claims', '', true);
  else
    raise notice 'TEST 2: sin recruiter admin; se omiten aserciones de pool';
  end if;

  -- Limpieza de datos de prueba.
  update public.headmount_codigos set usado_at = null, lead_id = null
   where lead_id in (select id from public.onboarding_leads where token like 'zt_test_%');
  delete from public.rooster_interno where email like 'zt-test-%@example.com';
  delete from public.onboarding_leads where token like 'zt_test_%';

  raise notice 'TODAS LAS PRUEBAS DE ONBOARDING PASARON';
end
$test$;
