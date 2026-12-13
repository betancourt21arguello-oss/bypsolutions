-- ============================================================================
-- Migration: Onboarding post-apply (firma / capacitacion / headmount / Minute)
-- ----------------------------------------------------------------------------
-- Contexto
--   Al terminar /aitrainer/apply la persona queda registrada en EmpowerLink,
--   pero el proceso NO termina ahi: le falta la capacitacion y la firma, y
--   despues el supervisor decide que se hace con el headmount y se le crea la
--   cuenta de Minute.
--
--   El portal (portal-app) muestra el estado con los `flag` que ya trae
--   public.equipo_empowerlink (los escribe el proceso de EmpowerLink; el portal
--   NO los pisa) y guarda aqui la DECISION del supervisor.
--
-- Contenido
--   1. public.recruit_headmount_decision: 1 fila por recruit, escritura solo
--      via RPC SECURITY DEFINER (supervisor/admin).
--   2. public.get_onboarding_equipo(p_supervisor_id): filas del equipo con
--      flag, contrato firmado, decision y estado de Minute.
--   3. public.rpc_onboarding_decidir(...): upsert de la decision.
--   4. public.rpc_onboarding_eliminar(...): inactivados = true (deja de salir
--      en el portal).
--   5. public.v_headmount_envios: vista que lee el App Script del spreadsheet
--      (service_role) para las hojas 'datos' (enviar) y 'ventas' (vender).
--
-- Idempotente: se puede aplicar mas de una vez.
-- ============================================================================

SET search_path = '';

-- ----------------------------------------------------------------------------
-- 1. Tabla de decision de headmount
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recruit_headmount_decision (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Una decision vigente por persona. ON DELETE CASCADE: si se borra el
  -- recruit, la decision se va con el.
  recruit_id    uuid NOT NULL UNIQUE
                  REFERENCES public.recruits(id) ON DELETE CASCADE,

  -- Que se hace con el headmount.
  --   enviar = se envia (comodato)   -> hoja 'datos'
  --   vender = se vende              -> hoja 'ventas'
  --   propio = ya tiene headmount    -> no va a ninguna hoja
  decision      text NOT NULL
                  CHECK (decision IN ('enviar', 'vender', 'propio')),

  -- Solo aplica a 'enviar':
  --   cobro_destino = se paga al recibir
  --   envio_pagado  = se paga al enviar
  shipping_mode text
                  CHECK (shipping_mode IN ('cobro_destino', 'envio_pagado')),

  decided_by    uuid,
  decided_at    timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT recruit_headmount_decision_shipping_check CHECK (
    (decision = 'enviar' AND shipping_mode IS NOT NULL)
    OR (decision <> 'enviar' AND shipping_mode IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_recruit_headmount_decision_decision
  ON public.recruit_headmount_decision (decision, decided_at);

COMMENT ON TABLE public.recruit_headmount_decision IS
  'Decision del supervisor sobre el headmount de un recluta de apply. Escritura solo via rpc_onboarding_decidir (supervisor/admin).';
COMMENT ON COLUMN public.recruit_headmount_decision.shipping_mode IS
  'Solo para decision=enviar: cobro_destino (se paga al recibir) o envio_pagado (se paga al enviar).';

ALTER TABLE public.recruit_headmount_decision ENABLE ROW LEVEL SECURITY;

-- Sin politicas: ni anon ni authenticated leen ni escriben la tabla directo.
-- Todo pasa por los RPC SECURITY DEFINER de abajo.
REVOKE ALL ON public.recruit_headmount_decision FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recruit_headmount_decision TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Helper: el llamante es supervisor o admin
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._onboarding_es_supervisor_o_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.recruiters r
     WHERE r.id = auth.uid()
       AND r.role IN ('supervisor', 'admin')
  );
$$;

REVOKE ALL ON FUNCTION public._onboarding_es_supervisor_o_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._onboarding_es_supervisor_o_admin() TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. get_onboarding_equipo: estado del pipeline para el portal
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_onboarding_equipo(text);

CREATE FUNCTION public.get_onboarding_equipo(p_supervisor_id text)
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
    ON r.id::text = e.participante_id::text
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

-- ----------------------------------------------------------------------------
-- 4. rpc_onboarding_decidir: upsert de la decision de headmount
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.rpc_onboarding_decidir(uuid, text, text);

CREATE FUNCTION public.rpc_onboarding_decidir(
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
     WHERE e.participante_id::text = p_recruit_id::text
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
     WHERE e.participante_id::text = p_recruit_id::text;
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

-- ----------------------------------------------------------------------------
-- 5. rpc_onboarding_eliminar: la persona deja de salir en el portal
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.rpc_onboarding_eliminar(uuid);

CREATE FUNCTION public.rpc_onboarding_eliminar(p_recruit_id uuid)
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
   WHERE e.participante_id::text = p_recruit_id::text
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

-- ----------------------------------------------------------------------------
-- 6. Vista para el App Script del spreadsheet (service_role)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_headmount_envios AS
SELECT
  d.id            AS decision_id,
  d.recruit_id,
  d.decision,
  d.shipping_mode,
  d.decided_at,
  r.full_name,
  r.id_number,
  r.whatsapp,
  r.address,
  r.estado,
  r.municipio,
  r.parroquia,
  r.zoom_office
FROM public.recruit_headmount_decision d
JOIN public.recruits r
  ON r.id = d.recruit_id
WHERE d.decision IN ('enviar', 'vender');

COMMENT ON VIEW public.v_headmount_envios IS
  'Filas para el spreadsheet: decision=enviar va a la hoja datos, decision=vender a la hoja ventas. La lee el App Script con la service_role key.';

REVOKE ALL ON public.v_headmount_envios FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.v_headmount_envios TO service_role;

RESET search_path;
