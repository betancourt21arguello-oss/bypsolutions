-- ============================================================================
-- minute_scrapper -> get_minute_dia(): actividad de Minute por POSICION
--
-- Creada para scripts/firebaseai/minute-scraper.cjs (migracion ...061).
-- Consumida por portal-app ("Asesores Comerciales activos") y por
-- aitrainer/informediario.
--
-- POR QUE UNA RPC Y NO UN .from()
--   minute_scrapper tiene RLS ACTIVADO y sin policies para anon/authenticated
--   (verificado en vivo: anon .from("minute_scrapper") -> 0 filas, sin error).
--   Es el mismo caso que equipo_empowerlink, y por eso va por SECURITY DEFINER
--   en vez de abrirle la tabla al mundo.
--
-- QUE HACE ESTA FUNCION Y CUAL NO
--   - Devuelve la actividad de UN dia (p_fecha), agregada por posicion.
--   - NO devuelve minutos de toda la historia, ni las URLs firmadas (caducan
--     ~1 h), ni los blobs. Es un resumen de un dia.
--   - NO escribe nada. Es de solo lectura.
--
-- PRIVACIDAD
--   Devuelve `user_label` pero NO `user_email`: informediario se sirve con la
--   clave anon y no hay razon para publicar los correos de las cuentas.
-- ============================================================================

DROP FUNCTION IF EXISTS public.get_minute_dia(date);
CREATE FUNCTION public.get_minute_dia(p_fecha date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  -- Sin parametro cae a HOY en America/Caracas, no a CURRENT_DATE: el latter
  -- es la fecha UTC del servidor y cerca de medianoche es otro dia (el mismo
  -- bug que ya documenta get_informe_rango).
  v_fecha date := COALESCE(p_fecha, (now() AT TIME ZONE 'America/Caracas')::date);
BEGIN
  RETURN COALESCE((
    WITH dia AS (
      -- El corte es ESTRICTO por video_date. `video_date` ya es fecha de
      -- CALENDARIO en Caracas (la calcula el scraper con Intl.DateTimeFormat),
      -- asi que no se toca ni se reparte por horas: el dia del informe corre de
      -- D-1 20:01 a D 20:00, y la cola de la noche de D-1 va soldada a horas de
      -- D. Contarla seria el error que la migracion ...060 ya corrigio para otro
      -- origen; aca lo unico honesto es quedarse con el dia D.
      SELECT *
      FROM public.minute_scrapper
      WHERE video_date = v_fecha
    ),
    por_cuenta AS (
      -- LA REGLA DE MAPEO VIVE AQUI, EN UN SOLO LUGAR.
      -- El roster llama a estos marcadores de forma cambiante: "Asesor Comercial",
      -- "Asesor Comercial 001", "Asesor Comercial 14", "Asesor Comercial 016"...
      -- TODOS son la MISMA posicion. Por eso el cruce es POR NUMERO, nunca por
      -- texto, y `posicion` sale ya calculada para que los dos portales no
      -- reimplementen la regla ni puedan divergir (que es como una persona
      -- terminaria con los minutos de otra).
      --   posicion 1  <- "Asesor Comercial"      (sin digitos => 1)
      --   posicion 2  <- "Asesor Comercial 2"
      --   posicion 14 <- "Asesor Comercial 14"
      SELECT
        user_email,
        MAX(user_label) AS user_label,
        CASE
          WHEN btrim(MAX(user_label)) ~ '([0-9]+)\s*$'
            THEN (regexp_match(btrim(MAX(user_label)), '([0-9]+)\s*$'))[1]::int
          ELSE 1
        END AS posicion,
        MAX(organization_name) AS organizacion
      FROM dia
      GROUP BY user_email
    ),

    resumen AS (
      -- Una fila daily_summary por usuario y dia.
      SELECT
        user_email,
        COALESCE(SUM(day_total_minutes), 0)   AS minutos,
        COALESCE(SUM(day_session_count), 0)   AS sesiones,
        COALESCE(SUM(day_video_count), 0)     AS videos,
        COALESCE(BOOL_OR(COALESCE(logged_in_today, false)), false) AS logged_in_today,
        MAX(last_activity_at)                  AS last_activity_at
      FROM dia
      WHERE row_type = 'daily_summary'
      GROUP BY user_email
    ),
    videos AS (
      -- Una fila por video subido. De aqui sale el desglose de calidad, que es
      -- lo que de verdad hace util el dato: no es lo mismo 60 min sin marcar
      -- que 60 min aprobadas.
      SELECT
        user_email,
        COUNT(*)                                       AS videos,
        COUNT(*) FILTER (WHERE approval = 'approved') AS aprobados,
        COUNT(*) FILTER (WHERE approval = 'flagged')  AS flagged,
        COALESCE(SUM(duration_minutes), 0)             AS minutos_video,
        COUNT(DISTINCT task_name)                      AS tareas,
        COUNT(*) FILTER (WHERE bonus_rate)             AS bonus,
        MIN(quality_overall)                           AS calidad
      FROM dia
      WHERE row_type = 'video'
      GROUP BY user_email
    )
    SELECT jsonb_agg(
             jsonb_build_object(
               'posicion',         p.posicion,
               'user_label',       p.user_label,
               'organizacion',     p.organizacion,
               'video_date',       v_fecha,
               'minutos',          ROUND(COALESCE(r.minutos, 0)::numeric, 2),
               'sesiones',         COALESCE(r.sesiones, 0),
               'videos',           COALESCE(v.videos, COALESCE(r.videos, 0)),
               'aprobados',        COALESCE(v.aprobados, 0),
               'flagged',          COALESCE(v.flagged, 0),
               'bonus',            COALESCE(v.bonus, 0),
               'tareas',           COALESCE(v.tareas, 0),
               'minutos_video',    ROUND(COALESCE(v.minutos_video, 0)::numeric, 2),
               'calidad',          v.calidad,
               'logged_in_today',  COALESCE(r.logged_in_today, false),
               'last_activity_at', r.last_activity_at
             )
             ORDER BY p.posicion
           )
    FROM por_cuenta p
    LEFT JOIN resumen r ON r.user_email = p.user_email
    LEFT JOIN videos  v ON v.user_email = p.user_email
  ), '[]'::jsonb);
END;
$fn$;

COMMENT ON FUNCTION public.get_minute_dia(date) IS
  'Actividad de Minute de UN dia (video_date = p_fecha, fecha de CALENDARIO en America/Caracas) agregada por posicion de Asesor Comercial. posicion = digitos del user_label; label sin digitos ("Asesor Comercial") = 1. Devuelve jsonb, sin user_email. Solo lectura.';

-- authenticated lo necesita portal-app (que inicia sesion) y anon lo necesita
-- informediario (que se sirve con la clave anon). Un solo RPC para los dos.
GRANT EXECUTE ON FUNCTION public.get_minute_dia(date) TO anon, authenticated;
