-- ============================================================================
-- Fix get_equipo() ("Mi equipo" del portal) para devolver horas netas del mes
-- actual (horas_aprobadas - prev_month) y agregar las cuentas Tier 2
-- vinculadas via podio_roster_links, igual que get_equipo_global().
--
-- Problema:
--   get_equipo() devolvia el valor bruto de horas_aprobadas (acumulado que
--   arrastrra prev_month), mientras que el podio (?agente=) y
--   get_equipo_global() muestran horas netas del mes. Por eso el portal
--   mostraba p. ej. "49.90 h aprobadas" para un agente cuyo podio muestra el
--   valor neto del mes, y no coincidían.
--
--   Además, un mismo agente puede aparecer como fila Tier 1 (equipo_empowerlink)
--   y como fila Tier 2 (equipo_tier2 aprobada) si su cuenta Tier 2 está
--   vinculada a su URL de Podio. El match por nombre falla cuando el nombre
--   Tier 2 está truncado (p. ej. "Maria Del Valle..." vs "Maria Del Valle
--   Villegas De Torin"), por eso se ve duplicado. El match ahora se hace por
--   email, que es confiable.
--
-- Solucion:
--   * horas_aprobadas = round(greatest(horas_aprobadas - prev_month, 0), 2)
--     para Tier 1 (equipo_empowerlink).
--   * Para agentes vinculados en podio_roster_links, se suman las horas de
--     todas las cuentas Tier 2 vinculadas (netas de su prev_month) y se
--     excluyen esas filas Tier 2 sueltas para no duplicar (match por email).
--   * no_aprobadas sigue la misma regla (agregado vinculado o valor crudo).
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
  WITH links AS (
    SELECT
      lower(btrim(l.podio_agent))    AS agent_key,
      lower(btrim(l.tier2_email))    AS email_key,
      l.created_at,
      t.horas_aprobadas,
      t.no_aprobadas,
      t.prev_month,
      t.headmount_propio,
      t.updated_at
    FROM public.podio_roster_links l
    LEFT JOIN public.equipo_tier2 t
      ON lower(btrim(t.email)) = lower(btrim(l.tier2_email))
     AND t.status = 'complete'
     AND t.aprobacion_status = 'aprobado'
  ),
  links_agg AS (
    SELECT
      agent_key,
      count(*)::int AS cuentas,
      (array_agg(email_key ORDER BY created_at))[1] AS email_principal,
      coalesce(sum(public._podio_horas_num(horas_aprobadas)), 0) AS horas,
      coalesce(sum(public._podio_horas_num(no_aprobadas)), 0)    AS no_aprobadas,
      coalesce(sum(public._podio_horas_num(prev_month)), 0)      AS prev_month,
      bool_or(coalesce(headmount_propio, false))                 AS headmount_propio,
      max(updated_at)                                            AS updated_at
    FROM links
    GROUP BY agent_key
  )
  -- Tier 1: equipo_empowerlink del reclutador, horas netas del mes.
  -- Si el nombre del agente coincide con un podio_agent vinculado, se usan
  -- las horas agregadas de todas sus cuentas Tier 2 vinculadas.
  SELECT
    e.nombre,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(greatest(a.horas - a.prev_month, 0), 2)::text
      ELSE round(greatest(public._podio_horas_num(e.horas_aprobadas) - public._podio_horas_num(e.prev_month), 0), 2)::text
    END AS horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.no_aprobadas, 2)::text
      ELSE e.no_aprobadas
    END AS no_aprobadas,
    e.supervisor::text,
    e.flag,
    e.participante_id::text,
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
  LEFT JOIN links_agg a
    ON lower(btrim(e.nombre)) = a.agent_key
  WHERE e.suppervisot_id::text = p_supervisor_id
    AND COALESCE(e.origen, 'equipo') <> 'apply'

  UNION ALL

  -- Tier 2 aprobado del reclutador. Si la cuenta esta vinculada (su email
  -- aparece en podio_roster_links apuntando a un podio_agent que coincide con
  -- una fila Tier 1 de este supervisor), sus horas ya se sumaron en la ficha
  -- base, asi que no se muestra suelta para no duplicar. El match es por
  -- email, no por nombre, porque el nombre Tier 2 puede estar truncado.
  SELECT
    coalesce(t.full_name, t.email) AS nombre,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(greatest(a.horas - a.prev_month, 0), 2)::text
      ELSE round(greatest(public._podio_horas_num(t.horas_aprobadas) - public._podio_horas_num(t.prev_month), 0), 2)::text
    END AS horas_aprobadas,
    CASE WHEN a.agent_key IS NOT NULL
      THEN round(a.no_aprobadas, 2)::text
      ELSE t.no_aprobadas
    END AS no_aprobadas,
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
    (m.equipo_tier2_id IS NOT NULL) AS tiene_minute
  FROM public.equipo_tier2 t
  LEFT JOIN links_agg a
    ON lower(btrim(coalesce(t.full_name, t.email))) = a.agent_key
  LEFT JOIN public.recruiters r ON r.id = t.recruiter_id
  LEFT JOIN public.minute_credentials m ON m.equipo_tier2_id = t.id
  WHERE t.status = 'complete'
    AND t.aprobacion_status = 'aprobado'
    AND t.recruiter_id::text = p_supervisor_id
    AND (
      a.agent_key IS NOT NULL
      OR NOT EXISTS (
        SELECT 1
        FROM public.podio_roster_links l
        WHERE lower(btrim(l.tier2_email)) = lower(btrim(t.email))
      )
    )
    AND NOT EXISTS (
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
  'Equipo del reclutador (Tier 1 + Tier 2 aprobado) con horas netas del mes actual: horas_aprobadas - prev_month. Para agentes vinculados via podio_roster_links, suma horas netas de todas las cuentas vinculadas. Elimina filas Tier 2 duplicadas cuando el email de la cuenta Tier 2 esta vinculado a un agente Tier 1 del mismo supervisor (match por email, robusto contra nombres truncados).';
