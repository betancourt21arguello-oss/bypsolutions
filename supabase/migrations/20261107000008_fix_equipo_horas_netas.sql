-- ============================================================================
-- Fix get_equipo() ("Mi equipo" del portal) para devolver horas del mes
-- corriente segun daily_podio (igual que @aitrainer/podio), y no el acumulado
-- historico de equipo_empowerlink.
--
-- Problema:
--   1. get_equipo() devolvia horas_aprobadas (acumulado historico) de
--      equipo_empowerlink, mientras que el podio (?agente=) muestra horas del
--      mes en curso desde daily_podio. Oliver mostraba 49.90 en el portal y
--      2.00 en el podio.
--   2. Maria Del Valle Villegas De Torin aparecía duplicada (fila Tier 1 y
--      fila Tier 2) y se mostraba como Tier 1 cuando deberia ser Tier 2.
--
-- Solucion:
--   * horas_aprobadas = horas_mes de get_podio_mes() (produccion del mes
--     corriente en daily_podio), coincidiendo con el podio.
--   * Para agentes vinculados via podio_roster_links, se usa participante_id
--     con prefijo t2: para que el frontend los muestre en Equipo Tier 2.
--   * Se eliminan filas Tier 2 vinculadas para evitar duplicados (match por
--     email, robusto contra nombres truncados).
-- ============================================================================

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
  tiene_minute            boolean
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  WITH mes_produccion AS (
    -- Horas del mes corriente desde daily_podio (misma fuente que el podio).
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
  -- Si esta vinculado a cuentas Tier 2, participante_id es t2: para que el
  -- frontend lo muestre en la seccion Equipo Tier 2.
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
    false AS tiene_minute
  FROM public.equipo_empowerlink e
  LEFT JOIN mes_produccion mp
    ON lower(btrim(e.nombre)) = lower(btrim(mp.nombre))
  LEFT JOIN links_agg la
    ON lower(btrim(e.nombre)) = la.agent_key
  WHERE e.suppervisot_id::text = p_supervisor_id
    AND COALESCE(e.origen, 'equipo') <> 'apply'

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
    (mc.equipo_tier2_id IS NOT NULL) AS tiene_minute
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
  'Equipo del reclutador (Tier 1 + Tier 2 aprobado) con horas del mes corriente desde daily_podio (get_podio_mes), igual que el podio. Para agentes vinculados via podio_roster_links, devuelve participante_id t2: para que el frontend los muestre en Equipo Tier 2. Elimina filas Tier 2 duplicadas vinculadas a un Tier 1 del mismo supervisor (match por email).';
