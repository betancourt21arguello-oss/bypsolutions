-- ============================================================
-- Prueba del flujo de onboarding (aitrainer/inicia -> portal-app).
-- Se ejecuta después de las migraciones 20261229000000/10/20. Toda la
-- prueba termina con un RAISE EXCEPTION 'TEST_OK' que hace rollback
-- de la transacción: no deja filas ni secretos en la base.
-- ============================================================
do $test$
declare
  v_admin uuid := '96f596b5-27a1-4b36-ba45-1efb3c46da3b';
  v_sup text := 'fac442dc-b8c4-4eb0-9d4e-f4cfd78002c5';
  v_tok text;
  v_lead uuid;
  v_tok_p text;
  v_lead_p uuid;
  v_ok boolean;
  v_txt text;
  v_json jsonb;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin::text, 'role', 'authenticated')::text, true);

  insert into public."minute-orgs" (titulo, org, type) values ('QA Org', 'QA_ORG', 'empowerlink');

  -- 1) Registro (como onboarding-progreso: iniciar)
  select token into v_tok from public.onboarding_iniciar('QA Inicia', 'qa-inicia-test@example.com', '99999999', 'V', 'device');
  if v_tok is null then raise exception 'FAIL 1 iniciar sin token'; end if;
  select id into v_lead from public.onboarding_leads where token = v_tok;

  -- 2) Paso details con la clave de Minute: debe ir a Vault, no a la columna
  perform public.onboarding_guardar_paso(v_tok, 'details', jsonb_build_object(
    'nombre', 'QA Inicia', 'telefono', '04120000000', 'fechaNacimiento', '1990-01-01', 'minutePassword', 'Prueba123'));
  select (minute_password_secret_id is not null and minute_password is null) into v_ok from public.onboarding_leads where id = v_lead;
  if not v_ok then raise exception 'FAIL 2 la clave no quedo en vault'; end if;
  v_txt := public.onboarding_clave_agente(v_lead);
  if v_txt is distinct from 'Prueba123' then raise exception 'FAIL 2b clave_agente=%', v_txt; end if;
  select minute_password into v_txt from public.onboarding_get(v_tok);
  if v_txt is distinct from 'Prueba123' then raise exception 'FAIL 2c onboarding_get clave=%', v_txt; end if;

  -- 3) Verificar la compra antes del envío, sin activar al agente.
  insert into public.headmount_codigos (codigo) values ('ABCD-1234');
  if has_function_privilege('anon', 'public.onboarding_inicia_confirmar_compra(text,text)', 'execute') then
    raise exception 'FAIL 3a la RPC de confirmación no debe ser pública';
  end if;
  v_json := public.onboarding_inicia_confirmar_compra(v_tok, 'no válido');
  if v_json->>'reason' is distinct from 'codigo_invalido' then raise exception 'FAIL 3b código inválido'; end if;
  v_json := public.onboarding_inicia_confirmar_compra(v_tok, 'abcd-1234');
  if v_json->>'ok' is distinct from 'true' then raise exception 'FAIL 3c código válido'; end if;
  v_json := public.onboarding_inicia_confirmar_compra(v_tok, 'ABCD-1234');
  if v_json->>'ok' is distinct from 'true' then raise exception 'FAIL 3d reintento del mismo registro'; end if;
  if exists (select 1 from public.onboarding_leads where id = v_lead and (activado_at is not null or headmount_paid)) then
    raise exception 'FAIL 3e confirmar no debe activar al agente';
  end if;

  perform public.onboarding_guardar_paso(v_tok, 'entorno', jsonb_build_object('entorno', 'residencial'));
  perform public.onboarding_submit(v_tok, 'comprar', null, false, null, null, null);
  select estado into v_txt from public.onboarding_leads where id = v_lead;
  if v_txt <> 'revision' then raise exception 'FAIL 3 estado tras submit=%', v_txt; end if;

  -- 4) Pool: aparece comodato y compra
  select exists (select 1 from public.onboarding_pool() where id = v_lead) into v_ok;
  if not v_ok then raise exception 'FAIL 4 compra no aparece en el pool'; end if;

  -- 5) Tomar, activar compra, crear cuenta (registrar), validar código
  perform public.onboarding_tomar(v_lead);
  perform public.onboarding_aprobar_compra(v_lead);
  select estado into v_txt from public.onboarding_leads where id = v_lead;
  if v_txt <> 'aprobado' then raise exception 'FAIL 5 estado tras aprobar_compra=%', v_txt; end if;

  v_json := public.onboarding_validar_codigo_equipo(v_lead, 'ABCD-1234');
  if (v_json->>'reason') <> 'cuenta_no_creada' then raise exception 'FAIL 5b codigo antes de cuenta=%', v_json; end if;

  v_json := public.onboarding_registrar_minute(v_lead, 'qa-inicia-test@example.com', 'Prueba123', 'QA_ORG');
  if not (v_json->>'ok')::boolean then raise exception 'FAIL 5c registrar_minute'; end if;

  v_json := public.onboarding_validar_codigo_equipo(v_lead, 'ABCD-1234');
  if not (v_json->>'ok')::boolean then raise exception 'FAIL 5d validar codigo=%', v_json; end if;

  -- 6) Credenciales de Minute (perfil)
  select password into v_txt from public.onboarding_credenciales(v_lead);
  if v_txt is distinct from 'Prueba123' then raise exception 'FAIL 6 credenciales=%', v_txt; end if;

  -- 7) Activar: tier 1 -> Mi equipo + rooster_interno
  v_json := public.onboarding_activar_tier(v_lead, 1::smallint);
  if not (v_json->>'ok')::boolean then raise exception 'FAIL 7 activar=%', v_json; end if;
  select estado into v_txt from public.onboarding_leads where id = v_lead;
  if v_txt <> 'activo' then raise exception 'FAIL 7b estado=%', v_txt; end if;
  select exists (select 1 from public.rooster_interno where email = 'qa-inicia-test@example.com' and nombre = 'QA Inicia') into v_ok;
  if not v_ok then raise exception 'FAIL 7c no quedo en rooster_interno'; end if;

  -- 8) Mi equipo, pago y contrato por tipo
  select exists (select 1 from public.onboarding_mis_leads() where id = v_lead and estado = 'activo') into v_ok;
  if not v_ok then raise exception 'FAIL 8 no aparece en mis_leads'; end if;
  select tiene_pago into v_ok from public.onboarding_pagos_equipo() where lead_id = v_lead;
  if v_ok is distinct from false then raise exception 'FAIL 8b pago deberia faltar'; end if;
  select org_type into v_txt from public.onboarding_contrato_por_email('qa-inicia-test@example.com');
  if v_txt is distinct from 'empowerlink' then raise exception 'FAIL 8c contrato tipo=%', v_txt; end if;

  -- 9) Headmount propio: fuera del pool, visible en freelancers, asignable
  select token into v_tok_p from public.onboarding_iniciar('QA Propio', 'qa-inicia-propio@example.com', '88888888', 'V', 'device');
  select id into v_lead_p from public.onboarding_leads where token = v_tok_p;
  v_json := public.onboarding_inicia_confirmar_compra(v_tok_p, 'ABCD-1234');
  if v_json->>'reason' is distinct from 'codigo_invalido' then raise exception 'FAIL 9d código vinculado a otro lead'; end if;
  update public.onboarding_leads set intentos_codigo = 10 where id = v_lead_p;
  v_json := public.onboarding_inicia_confirmar_compra(v_tok_p, 'ABCD-1234');
  if v_json->>'reason' is distinct from 'demasiados_intentos' then raise exception 'FAIL 9e límite de intentos'; end if;
  perform public.onboarding_guardar_paso(v_tok_p, 'details', jsonb_build_object(
    'nombre', 'QA Propio', 'telefono', '04121111111', 'fechaNacimiento', '1990-01-01', 'minutePassword', 'Prueba456'));
  perform public.onboarding_submit(v_tok_p, 'propio', null, false, null, null, null);
  select exists (select 1 from public.onboarding_pool() where id = v_lead_p) into v_ok;
  if v_ok then raise exception 'FAIL 9 propio no debe estar en el pool'; end if;
  select exists (select 1 from public.onboarding_freelancers() where id = v_lead_p) into v_ok;
  if not v_ok then raise exception 'FAIL 9b propio debe estar en freelancers'; end if;
  perform public.onboarding_asignar_supervisor(v_lead_p, v_sup);
  select supervisor_id into v_txt from public.onboarding_leads where id = v_lead_p;
  if v_txt is distinct from v_sup then raise exception 'FAIL 9c asignacion'; end if;

  -- 10) Clave de un propio: se guardo en Vault
  if public.onboarding_clave_agente(v_lead_p) is distinct from 'Prueba456' then raise exception 'FAIL 10 clave propio'; end if;

  raise exception 'TEST_OK: 10 bloques pasaron';
end;
$test$;
