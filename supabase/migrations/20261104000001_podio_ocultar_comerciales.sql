-- ============================================================================
-- Podio de agentes: ocultar personas comerciales
-- ----------------------------------------------------------------------------
-- El scraper de EmpowerLink vuelca TODA la tabla "Su gente" en
-- equipo_empowerlink. Esa tabla incluye personas de línea comercial, que se
-- identifican con `fuente = 'Empresa'` (por ejemplo los placeholders
-- "Asesor Comercial N" y "Alejandro Davila"). Esas personas no producen horas
-- de agente y deben verse solo en /aitrainer/empresas.
--
-- El frontend ya intentaba filtrarlas por el token "comercial" del nombre, pero
-- ese sufijo no siempre viene (la fila real quedó como "Alejandro Davila"), así
-- que el filtro se hace aquí, en la fuente, y no depende del nombre visible.
--
-- Se conserva la detección dinámica de la columna `prev_month` (puede existir
-- como "PREV_MONTH") que trae la migración 20261103000002. El DROP es necesario
-- porque el tipo de retorno ya cambió una vez y CREATE OR REPLACE no lo admite.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_podio_equipo();

DO $migration$
DECLARE
  v_col text;
BEGIN
  SELECT c.column_name INTO v_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name   = 'equipo_empowerlink'
    AND lower(c.column_name) = 'prev_month'
  ORDER BY (c.column_name = 'prev_month') DESC
  LIMIT 1;

  IF v_col IS NULL THEN
    ALTER TABLE public.equipo_empowerlink ADD COLUMN prev_month text;
    v_col := 'prev_month';
  END IF;

  EXECUTE format($fmt$
    CREATE OR REPLACE FUNCTION public.get_podio_equipo()
    RETURNS TABLE (
      nombre          text,
      horas_aprobadas text,
      no_aprobadas    text,
      supervisor      text,
      flag            text,
      suppervisot_id  uuid,
      updated_at      timestamptz,
      prev_month      text,
      tier            int,
      email           text,
      miembro_key     text,
      headmount_propio boolean
    )
    LANGUAGE sql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
      SELECT
        e.nombre,
        e.horas_aprobadas,
        e.no_aprobadas,
        e.supervisor,
        e.flag,
        e.suppervisot_id,
        e.updated_at,
        e.%I AS prev_month,
        1 AS tier,
        e.email,
        't1:' || coalesce(e.id::text, e.nombre) AS miembro_key,
        false AS headmount_propio
      FROM public.equipo_empowerlink e
      WHERE COALESCE(e.origen, 'equipo') <> 'apply'
        -- Personas comerciales: no son agentes de producción.
        AND lower(btrim(coalesce(e.fuente, ''))) <> 'empresa'
        AND e.nombre !~* '(^|\s)comercial(\s|$)'

      UNION ALL

      SELECT
        coalesce(t.full_name, t.email) AS nombre,
        t.horas_aprobadas,
        t.no_aprobadas,
        coalesce(t.supervisor, t.reclutador_alias) AS supervisor,
        t.flag,
        t.recruiter_id AS suppervisot_id,
        t.updated_at,
        t.prev_month,
        2 AS tier,
        t.email,
        't2:' || t.id::text AS miembro_key,
        t.headmount_propio
      FROM public.equipo_tier2 t
      WHERE t.status = 'complete';
    $body$;
  $fmt$, v_col);
END
$migration$;

GRANT EXECUTE ON FUNCTION public.get_podio_equipo() TO anon, authenticated;
