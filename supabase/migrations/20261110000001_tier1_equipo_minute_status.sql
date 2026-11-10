-- ============================================================================
-- Migration: minute_status en get_equipo() y asociacion segura de Minute T1
--
-- 1. tier1_asociar_minute: solo copia credenciales al recruit cuando el
--    minuto pendiente esta 'created'. Si esta 'pending' o 'error', marca el
--    recruit como 'error' sin copiar correo/clave nulos (evita
--    minute_email/minute_password NULL y minute_status='pending' en recruits).
-- 2. get_equipo(): devuelve minute_status del recruit (LEFT JOIN public.recruits
--    sobre e.participante_id = recruits.id) para que el portal pueda mostrar el
--    boton "Credenciales Minute" de Tier 1. Se relaja el filtro
--    COALESCE(e.origen, 'equipo') <> 'apply' para que los reclutas Tier 1 de
--    apply aparezcan en el equipo y el boton les sea alcanzable.
-- ============================================================================

-- 1) tier1_asociar_minute: copia condicional de credenciales
CREATE OR REPLACE FUNCTION public.tier1_asociar_minute(
  p_token text,
  p_recruit_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_password text;
  v_status text;
  v_minute_error text;
BEGIN
  SELECT email, minute_password, minute_status, minute_error
    INTO v_email, v_password, v_status, v_minute_error
    FROM public.minute_pending_tier1
   WHERE token = p_token;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'token_no_valido');
  END IF;

  IF v_status = 'created' THEN
    UPDATE public.recruits
       SET minute_email   = v_email,
           minute_password = v_password,
           minute_created_at = now(),
           minute_error    = NULL,
           minute_status   = 'created',
           minute_token    = p_token
     WHERE id = p_recruit_id;
  ELSE
    -- pending / error: no copiar credenciales nulas; marcar el recruit como error
    UPDATE public.recruits
       SET minute_status   = 'error',
           minute_error    = COALESCE(v_minute_error, 'minute_no_creada'),
           minute_token    = p_token,
           minute_created_at = NULL,
           minute_email    = NULL,
           minute_password = NULL
     WHERE id = p_recruit_id;
  END IF;

  UPDATE public.minute_pending_tier1
     SET asociado_en = now()
   WHERE token = p_token;

  RETURN jsonb_build_object(
    'ok', true,
    'minute_status', CASE WHEN v_status = 'created' THEN 'created' ELSE 'error' END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.tier1_asociar_minute(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tier1_asociar_minute(text, uuid) TO anon, authenticated;

-- 2) get_equipo(): anadir minute_status al retorno y hacer LEFT JOIN a recruits
DROP FUNCTION IF EXISTS public.get_equipo(text);

CREATE FUNCTION public.get_equipo(p_supervisor_id text)
RETURNS TABLE (
  nombre                  text,
  horas_aprobadas         text,
  no_aprobadas            text,
  supervisor              text,
  flag                    text,
  participante_id         text,
  tiene_headmount         boolean,
  estado                  text,
  inactivados             boolean,
  estado_devolucion_headmount text,
  guia_devolucion_headmount text,
  reingreso_recomendado   boolean,
  comentario_reingreso    text,
  motivo_inactivacion     text,
  tiene_minute            boolean,
  minute_status           text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  WITH mes_produccion AS (
    SELECT *
    FROM public.get_podio_mes()
  ),
  links AS (
    SELECT
      lower(btrim(l.podio_agent))    AS agent_key,
      lower(btrim(l.tier2_email))    AS email_key,
      l.created_at,
      t.id                           AS tier2_id
    FROM public.podio_roster_links l
    LEFT JOIN public.equipo_tier2 t
      ON lower(btrim(t.email)) = lower(btrim(l.tier2_email))
     AND t.status = 'complete'
     AND t.aprobacion_status = 'aprobado'
  ),
  links_agg AS (
    SELECT
      agent_key,
      (array_agg(tier2_id ORDER BY created_at))[1] AS tier2_id
    FROM links
    GROUP BY agent_key
  )
  -- Tier 1: equipo_empowerlink del reclutador.
  -- horas_aprobadas = produccion del mes corriente desde daily_podio.
  SELECT
    e.nombre,
    coalesce(round(mp.horas_mes, 2), 0)::text AS horas_aprobadas,
    e.no_aprobadas,
    e.supervisor::text,
    e.flag,
    CASE WHEN la.agent_key IS NOT NULL THEN 't2:' || la.tier2_id ELSE e.participante_id::text END AS participante_id,
    COALESCE(e.tiene_headmount, false),
    e.estado,
    COALESCE(e.inactivados, false),
    e.estado_devolucion_headmount,
    e.guia_devolucion_headmount,
    e.reingreso_recomendado,
    e.comentario_reingreso,
    e.motivo_inactivacion,
    false AS tiene_minute,
    r.minute_status
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruits r
    ON r.id = e.participante_id
  LEFT JOIN mes_produccion mp
    ON lower(btrim(e.nombre)) = lower(btrim(mp.nombre))
  LEFT JOIN links_agg la
    ON lower(btrim(e.nombre)) = la.agent_key
  WHERE e.suppervisot_id::text = p_supervisor_id

  UNION ALL

  -- Tier 2 aprobado del reclutador NO vinculado a un Tier 1 (standalone).
  -- Las cuentas vinculadas ya aparecen a traves de su fila Tier 1.
  SELECT
    coalesce(t.full_name, t.email) AS nombre,
    coalesce(round(mp.horas_mes, 2), 0)::text AS horas_aprobadas,
    t.no_aprobadas,
    coalesce(r.full_name, NULLIF(t.reclutador_alias, ''), t.supervisor, '')::text AS supervisor,
    t.flag,
    't2:' || t.id::text AS participante_id,
    COALESCE(t.headmount_propio, false) OR COALESCE(t.headmount_contract_signed, false) AS tiene_headmount,
    NULL::text AS estado,
    false AS inactivados,
    NULL::text AS estado_devolucion_headmount,
    NULL::text AS guia_devolucion_headmount,
    NULL::boolean AS reingreso_recomendado,
    NULL::text AS comentario_reingreso,
    NULL::text AS motivo_inactivacion,
    (mc.equipo_tier2_id IS NOT NULL) AS tiene_minute,
    NULL::text AS minute_status
  FROM public.equipo_tier2 t
  LEFT JOIN mes_produccion mp
    ON lower(btrim(coalesce(t.full_name, t.email))) = lower(btrim(mp.nombre))
  LEFT JOIN public.recruiters r ON r.id = t.recruiter_id
  LEFT JOIN public.minute_credentials mc ON mc.equipo_tier2_id = t.id
  WHERE t.status = 'complete'
    AND t.aprobacion_status = 'aprobado'
    AND t.recruiter_id::text = p_supervisor_id
    AND NOT EXISTS (
      -- Excluir cuentas Tier 2 vinculadas a un Tier 1 de este supervisor
      SELECT 1
      FROM public.podio_roster_links l2
      JOIN public.equipo_empowerlink e2
        ON lower(btrim(e2.nombre)) = lower(btrim(l2.podio_agent))
      WHERE lower(btrim(l2.tier2_email)) = lower(btrim(t.email))
        AND e2.suppervisot_id::text = p_supervisor_id
    )
$$;

GRANT EXECUTE ON FUNCTION public.get_equipo(text) TO anon, authenticated;

COMMENT ON FUNCTION public.get_equipo(text) IS
  'Equipo del reclutador (Tier 1 + Tier 2 aprobado) con horas del mes corriente desde daily_podio (get_podio_mes). Para agentes vinculados via podio_roster_links, devuelve participante_id t2:. Devuelve minute_status del recruit (Tier 1) para el boton Credenciales Minute del portal.');
