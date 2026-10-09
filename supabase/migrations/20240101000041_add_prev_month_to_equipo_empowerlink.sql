-- ============================================================================
-- Migration: prev_month para el podio (equipo_empowerlink + get_podio_equipo)
--
-- ESTADO REAL VERIFICADO EN PRODUCCION (proyecto gqairkxdsezjodrlvsue):
--   * equipo_empowerlink YA tiene la columna, pero fue creada con el nombre en
--     MAYUSCULAS "PREV_MONTH" (identificador entre comillas, sensible a
--     mayusculas - tipico del Table Editor de Supabase).
--   * 12 de 76 filas tienen valor (0.75, 2.82, 22.47, 3.04, ...).
--   * get_podio_equipo() desplegado devuelve 7 columnas SIN prev_month.
--
-- POR QUE NO BASTA "ADD COLUMN IF NOT EXISTS prev_month":
--   En PostgreSQL el identificador prev_month se pliega a minusculas, asi que NO
--   coincide con "PREV_MONTH" y se crearia una SEGUNDA columna vacia. El podio
--   leeria una columna siempre NULL y la compensacion quedaria inerte en
--   silencio (pago = horas sin descontar, sin ningun error visible).
--
-- ESTRATEGIA (idempotente, sin tocar datos y sin renombrar la columna para no
-- romper el proceso externo que la escribe desde el Table Editor):
--   1. Detectar la columna existente comparando lower(column_name).
--   2. Crear prev_month (minusculas) SOLO si no existe ninguna variante.
--   3. Recrear get_podio_equipo() seleccionando la columna detectada (EXECUTE
--      ... %I) y aliasandola AS prev_month, para que PostgREST devuelva la clave
--      JSON "prev_month" que espera el frontend
--      (aitrainer/podio/src/types.ts -> EquipoMember.prev_month).
-- ============================================================================

-- El RETURNS TABLE pasa de 7 a 8 columnas y CREATE OR REPLACE no permite
-- cambiar el tipo de retorno (42P13), por eso se hace DROP antes. Ambas
-- sentencias van en la misma transaccion: sin estado intermedio visible.
-- El GRANT del final es obligatorio: DROP revoca los privilegios.
DROP FUNCTION IF EXISTS public.get_podio_equipo();

DO $migration$
DECLARE
  v_col text;
BEGIN
  -- 1) Buscar cualquier variante del nombre (case-insensitive).
  --    Se prefiere el nombre canonico en minusculas si existiera.
  SELECT c.column_name INTO v_col
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name   = 'equipo_empowerlink'
    AND lower(c.column_name) = 'prev_month'
  ORDER BY (c.column_name = 'prev_month') DESC
  LIMIT 1;

  -- 2) Si no existe ninguna variante, crear la canonica.
  IF v_col IS NULL THEN
    ALTER TABLE public.equipo_empowerlink ADD COLUMN prev_month text;
    v_col := 'prev_month';
  END IF;

-- 3) Recrear el RPC devolviendo SIEMPRE la clave prev_month.
--    EXCLUYE filas origen='apply' (candidatos con datos de pago).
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
      prev_month      text
    )
    LANGUAGE sql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
      SELECT nombre, horas_aprobadas, no_aprobadas, supervisor, flag,
             suppervisot_id, updated_at, %I AS prev_month
      FROM public.equipo_empowerlink
      WHERE COALESCE(origen, 'equipo') <> 'apply';
    $body$;
  $fmt$, v_col);

  RAISE NOTICE '[podio] prev_month resuelto desde la columna %', v_col;
END
$migration$;

GRANT EXECUTE ON FUNCTION public.get_podio_equipo() TO anon, authenticated;