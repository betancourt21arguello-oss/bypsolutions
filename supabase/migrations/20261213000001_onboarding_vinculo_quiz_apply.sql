-- =============================================================================
-- 20261213000001: Vinculo quiz<->apply en runtime + arreglo del join de onboarding
-- =============================================================================
-- Problema 1 — el "vinculo" quiz<->apply era en realidad un BORRADO:
--   sync_formulario_aitrainer_on_recruits (trigger en recruits INSERT/UPDATE)
--   DELETEaba el lead de "formulario-aitrainer" cuando otro registro tenia los
--   ultimos 7 digitos de whatsapp iguales. Consecuencias:
--     * las respuestas del quiz se perdian para siempre;
--     * si el formato del whatsapp diferia mas alla de esos 7 digitos (o el
--       lead aplico con otro numero/email), el match fallaba y el lead seguia
--       apareciendo en el Pool despues de aplicar ("a veces no funciona");
--     * email e id_number jamas se usaban, aunque ambos lados SIEMPRE tienen
--       email (el API del quiz rechaza sin email; apply guarda
--       step2_email/step1_email).
--   Ahora la funcion VINCULA en vez de borrar: pone "recruit_id" en la fila del
--   quiz que coincida por whatsapp (ultimos 7 digitos), email o id_number.
--   El Pool deja de mostrar filas con recruit_id (filtro nuevo en el cliente)
--   y "Mis leads reclamados" conserva el lead con chip "Aplicó" — el
--   supervisor sigue viendo a la persona desde el quiz hasta el onboarding.
--
-- Problema 2 — el join de onboarding usa la columna equivocada:
--   get_onboarding_equipo / rpc_onboarding_decidir / rpc_onboarding_eliminar
--   comparaban e.participante_id::text = recruit_id, pero participante_id es
--   el id del participante DENTRO de EmpowerLink (ej. "8bb9b772-..."), nunca
--   el recruits.id. La columna que SI es recruits.id es equipo_empowerlink.id
--   (la fija el trigger trg_zz_equipo_pago_ensure en cada INSERT y el
--   backfill 20241003000063). En produccion ese join daba 0 filas:
--     * la seccion Onboarding salia VACIA;
--     * aprobar fallaba con "Ese recluta no pertenece a tu equipo";
--     * eliminar fallaba con "No se encontro a esa persona activa".
--   Ahora el join es COALESCE(NULLIF(e.id,''), e.participante_id): id primero
--   (camino real de produccion), participante_id como fallback (fixtures de
--   test y filas viejas sin id).
--
-- Idempotente: todo es CREATE OR REPLACE + backfill WHERE recruit_id IS NULL.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helpers de normalizacion (mismos criterios que usa el cliente del Pool:
--    solo digitos; email en minusculas/trim; id_number sin espacios/guiones)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._byp_wa_ultimos7(p_texto text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_texto IS NULL THEN ''
    ELSE right(regexp_replace(p_texto, '\D', '', 'g'), 7)
  END;
$$;

-- _byp_email_norm YA existe en produccion (parametro "p") con esta misma
-- normalizacion + gmail sin puntos ni tags: se crea con la MISMA firma para
-- no romper CREATE OR REPLACE (42P13) ni los demas llamadores.
CREATE OR REPLACE FUNCTION public._byp_email_norm(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $function$
WITH e AS (SELECT lower(btrim(COALESCE(p,''))) AS v), x AS (SELECT regexp_replace(v,'\\+[^@]*@','@') AS v FROM e)
SELECT CASE WHEN split_part(v,'@',2) IN ('gmail.com','googlemail.com') THEN replace(split_part(v,'@',1),'.','')||'@'||split_part(v,'@',2) ELSE v END FROM x;
$function$;

CREATE OR REPLACE FUNCTION public._byp_id_norm(p_texto text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_texto IS NULL THEN ''
    ELSE regexp_replace(p_texto, '\D', '', 'g')
  END;
$$;

-- Grants: solo los helpers NUEVOS. _byp_email_norm preexiste en produccion y
-- sus permisos se dejan como estan (otros llamadores los usan).
REVOKE ALL ON FUNCTION public._byp_wa_ultimos7(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public._byp_id_norm(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._byp_wa_ultimos7(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._byp_id_norm(text) TO authenticated, service_role;

COMMENT ON FUNCTION public._byp_wa_ultimos7(text) IS
  'Ultimos 7 digitos de un whatsapp/telefono (formato agnostico: +58 412-... y 0412... dan lo mismo).';
COMMENT ON FUNCTION public._byp_email_norm(p text) IS
  'Email normalizado (minusculas, sin tags +, gmail sin puntos): comparar apply vs quiz.';
COMMENT ON FUNCTION public._byp_id_norm(text) IS
  'Cedula/documento sin espacios ni guiones, para comparar apply vs quiz.';

-- -----------------------------------------------------------------------------
-- 2. sync_formulario_aitrainer_on_recruits: VINCULA en vez de borrar
--    (misma firma; los triggers trg_sync_formulario_aitrainer_recruits_ins/_upd
--    que ya apuntan aqui quedan con el comportamiento nuevo sin recrearlos)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_formulario_aitrainer_on_recruits()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_wa7   text;
  v_email text;
  v_id    text;
BEGIN
  IF NEW.id IS NULL THEN
    RETURN NEW;
  END IF;

  v_wa7   := public._byp_wa_ultimos7(NEW.whatsapp);
  v_email := public._byp_email_norm(NEW.email);
  v_id    := public._byp_id_norm(NEW.id_number);

  -- Sin nada con que matchear: no toca ninguna fila del quiz.
  IF v_wa7 = '' AND v_email = '' AND v_id = '' THEN
    RETURN NEW;
  END IF;

  -- Vincula (NO borra) la fila del quiz que corresponde a este recruit.
  -- Solo filas todavia sin vincular: el recruit_id ya puesto no se pisa.
  UPDATE public."formulario-aitrainer" f
     SET recruit_id = NEW.id
   WHERE f.recruit_id IS NULL
     AND (
       (length(v_wa7) = 7
         AND length(public._byp_wa_ultimos7(f.whatsapp)) = 7
         AND public._byp_wa_ultimos7(f.whatsapp) = v_wa7)
        OR (v_email <> ''
         AND public._byp_email_norm(f.email) = v_email)
        OR (v_id <> ''
         AND length(v_id) >= 6
         AND public._byp_id_norm(f.id_number) = v_id)
     );

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.sync_formulario_aitrainer_on_recruits() IS
  'Al insertar/actualizar un recruit, vincula (recruit_id) la fila del quiz que coincida por whatsapp (ultimos 7 digitos), email o id_number. Antes BORRABA la fila del quiz; ahora conserva las respuestas para el seguimiento.';

-- -----------------------------------------------------------------------------
-- 3. Backfill: vincula las filas del quiz que ya estan matcheadas pero sin
--    recruit_id (idempotente; solo corre donde recruit_id IS NULL)
-- -----------------------------------------------------------------------------
UPDATE public."formulario-aitrainer" f
   SET recruit_id = r.id
  FROM public.recruits r
 WHERE f.recruit_id IS NULL
   AND (
     (length(public._byp_wa_ultimos7(f.whatsapp)) = 7
       AND length(public._byp_wa_ultimos7(r.whatsapp)) = 7
       AND public._byp_wa_ultimos7(f.whatsapp) = public._byp_wa_ultimos7(r.whatsapp))
      OR (public._byp_email_norm(f.email) <> ''
       AND public._byp_email_norm(f.email) = public._byp_email_norm(r.email))
      OR (length(public._byp_id_norm(f.id_number)) >= 6
       AND public._byp_id_norm(f.id_number) = public._byp_id_norm(r.id_number))
   );

-- -----------------------------------------------------------------------------
-- 4. get_onboarding_equipo: el vinculo equipo->recruits es
--    equipo_empowerlink.id (= recruits.id, trigger trg_zz_equipo_pago_ensure +
--    backfill 20241003000063), con fallback a participante_id (fixtures y
--    filas viejas). Antes: r.id = e.participante_id daba 0 filas en prod.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_onboarding_equipo(p_supervisor_id text)
RETURNS TABLE (
  nombre            text,
  flag              text,
  participante_id   text,
  recruit_id        uuid,
  email             text,
  id_number         text,
  whatsapp          text,
  estado            text,
  municipio         text,
  parroquia         text,
  zoom_office       text,
  origen            text,
  inactivados       boolean,
  contrato_firmado_at timestamptz,
  decision          text,
  shipping_mode     text,
  decided_at        timestamptz,
  minute_status     text,
  minute_email      text,
  minute_created_at timestamptz,
  minute_error      text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_is_admin boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden ver el onboarding';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r WHERE r.id = v_uid AND r.role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin AND v_uid::text <> btrim(coalesce(p_supervisor_id, '')) THEN
    RAISE EXCEPTION 'Solo puedes ver tu propio equipo';
  END IF;

  RETURN QUERY
  SELECT
    e.nombre,
    e.flag,
    e.participante_id::text,
    r.id,
    r.email,
    r.id_number,
    r.whatsapp,
    r.estado,
    r.municipio,
    r.parroquia,
    r.zoom_office,
    COALESCE(e.origen, 'equipo')::text,
    COALESCE(e.inactivados, false),
    c.signed_at,
    d.decision,
    d.shipping_mode,
    d.decided_at,
    r.minute_status,
    r.minute_email,
    r.minute_created_at,
    r.minute_error
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruits r
    ON r.id::text = COALESCE(NULLIF(e.id::text, ''), e.participante_id::text)
  LEFT JOIN public.recruit_headmount_contracts c
    ON c.recruit_id = r.id
  LEFT JOIN public.recruit_headmount_decision d
    ON d.recruit_id = r.id
  WHERE e.suppervisot_id::text = btrim(coalesce(p_supervisor_id, ''))
    -- Eliminados: no salen en el portal.
    AND COALESCE(e.inactivados, false) = false
  ORDER BY e.nombre;
END;
$$;

COMMENT ON FUNCTION public.get_onboarding_equipo(text) IS
  'Filas del equipo del supervisor para la seccion Onboarding del portal: flag (firma/capacitacion), contrato firmado, decision de headmount y estado de Minute.';

REVOKE ALL ON FUNCTION public.get_onboarding_equipo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_onboarding_equipo(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. rpc_onboarding_decidir: check de equipo y update de tiene_headmount
--    tambien por e.id (antes: "Ese recluta no pertenece a tu equipo" siempre)
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.rpc_onboarding_decidir(uuid, text, text);

CREATE OR REPLACE FUNCTION public.rpc_onboarding_decidir(
  p_recruit_id    uuid,
  p_decision      text,
  p_shipping_mode text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid       uuid := auth.uid();
  v_is_admin  boolean;
  v_decision  text := lower(btrim(coalesce(p_decision, '')));
  v_shipping  text := NULLIF(lower(btrim(coalesce(p_shipping_mode, ''))), '');
  v_filas     integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden aprobar';
  END IF;

  IF v_decision NOT IN ('enviar', 'vender', 'propio') THEN
    RAISE EXCEPTION 'Decision invalida: %', p_decision;
  END IF;

  IF v_decision = 'enviar' THEN
    IF v_shipping IS NULL OR v_shipping NOT IN ('cobro_destino', 'envio_pagado') THEN
      RAISE EXCEPTION 'Para enviar headmount hay que indicar el modo de envio';
    END IF;
  ELSE
    v_shipping := NULL;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r WHERE r.id = v_uid AND r.role = 'admin'
  ) INTO v_is_admin;

  -- El recluta tiene que ser del equipo del supervisor (el admin pasa).
  IF NOT v_is_admin AND NOT EXISTS (
    SELECT 1
      FROM public.equipo_empowerlink e
     WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text
       AND e.suppervisot_id::text = v_uid::text
  ) THEN
    RAISE EXCEPTION 'Ese recluta no pertenece a tu equipo';
  END IF;

  INSERT INTO public.recruit_headmount_decision (
    recruit_id, decision, shipping_mode, decided_by, decided_at, updated_at
  )
  VALUES (p_recruit_id, v_decision, v_shipping, v_uid, now(), now())
  ON CONFLICT (recruit_id) DO UPDATE
     SET decision      = EXCLUDED.decision,
         shipping_mode = EXCLUDED.shipping_mode,
         decided_by    = EXCLUDED.decided_by,
         decided_at    = EXCLUDED.decided_at,
         updated_at    = now();

  -- "Ya tiene headmount" es el unico caso en que el roster ya puede decir que
  -- tiene equipo. En los otros dos el equipo se marca cuando llega.
  IF v_decision = 'propio' THEN
    UPDATE public.equipo_empowerlink e
       SET tiene_headmount = true
     WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text;
    GET DIAGNOSTICS v_filas = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'recruit_id', p_recruit_id,
    'decision', v_decision,
    'shipping_mode', v_shipping
  );
END;
$$;

COMMENT ON FUNCTION public.rpc_onboarding_decidir(uuid, text, text) IS
  'Registra la decision de headmount del supervisor: enviar (comodato), vender o propio.';

REVOKE ALL ON FUNCTION public.rpc_onboarding_decidir(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_onboarding_decidir(uuid, text, text) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. rpc_onboarding_eliminar: mismo arreglo de vinculo
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.rpc_onboarding_eliminar(uuid);

CREATE OR REPLACE FUNCTION public.rpc_onboarding_eliminar(p_recruit_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_is_admin boolean;
  v_filas    integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'No autenticado';
  END IF;

  IF NOT public._onboarding_es_supervisor_o_admin() THEN
    RAISE EXCEPTION 'Solo supervisores y admins pueden eliminar';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.recruiters r WHERE r.id = v_uid AND r.role = 'admin'
  ) INTO v_is_admin;

  UPDATE public.equipo_empowerlink e
     SET inactivados = true,
         motivo_inactivacion = COALESCE(e.motivo_inactivacion, 'eliminado_onboarding')
   WHERE COALESCE(NULLIF(e.id::text, ''), e.participante_id::text) = p_recruit_id::text
     AND (v_is_admin OR e.suppervisot_id::text = v_uid::text)
     AND COALESCE(e.inactivados, false) = false;

  GET DIAGNOSTICS v_filas = ROW_COUNT;

  IF v_filas = 0 THEN
    RAISE EXCEPTION 'No se encontro a esa persona activa en el equipo';
  END IF;

  RETURN jsonb_build_object('ok', true, 'inactivados', true, 'filas', v_filas);
END;
$$;

COMMENT ON FUNCTION public.rpc_onboarding_eliminar(uuid) IS
  'Inhabilita a la persona (equipo_empowerlink.inactivados = true) para que deje de aparecer en el portal.';

REVOKE ALL ON FUNCTION public.rpc_onboarding_eliminar(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_onboarding_eliminar(uuid) TO authenticated;
