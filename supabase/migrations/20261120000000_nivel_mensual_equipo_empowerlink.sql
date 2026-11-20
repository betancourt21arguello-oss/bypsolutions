-- ============================================================================
-- Migration: Nivel mensual en equipo_empowerlink (Oro / Plata / Bronce)
-- ============================================================================
-- Agrega columna `nivel` a equipo_empowerlink y la función
-- `rpc_asignar_niveles_mensual()` que se ejecuta el último día de cada mes
-- (hora Caracas) para asignar el nivel del mes siguiente según horas del mes.
--
-- Niveles:
--   oro    = antes tier 2 (115h+ mes anterior, o se mantiene)
--   plata  = antes tier 1 (default, 51h - 114h)
--   bronce = tier 0 (nuevo; abajo de 51h o sin aprobación de ascenso)
--
-- Reglas automáticas (efectivas desde el 1 del mes nuevo):
--   1. plata  + 115h+  -> oro   (automático)
--   2. oro    + 115h+  -> oro   (se mantiene; cuenta mes consecutivo para bono)
--   3. oro    + <101h  -> plata (automático)
--   4. plata  + <51h   -> SOLICITUD a supervisor (no automático: botón de supervisor)
--   5. bronce + >60h   -> SOLICITUD a supervisor (no automático: botón de supervisor)
-- ============================================================================

-- 1) Columnas de nivel en equipo_empowerlink
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS nivel text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'equipo_empowerlink_nivel_check'
  ) THEN
    ALTER TABLE public.equipo_empowerlink
      ADD CONSTRAINT equipo_empowerlink_nivel_check
      CHECK (nivel IS NULL OR nivel IN ('oro', 'plata', 'bronce'));
  END IF;
END $$;

-- Valor por defecto para filas sin nivel (plata = tier 1)
UPDATE public.equipo_empowerlink
SET nivel = 'plata'
WHERE nivel IS NULL
  AND COALESCE(origen, 'equipo') <> 'apply';

ALTER TABLE public.equipo_empowerlink
  ALTER COLUMN nivel SET DEFAULT 'plata';

-- Mes consecutivo en oro (para bono $15 / $25)
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS meses_consecutivos_oro integer DEFAULT 0;

UPDATE public.equipo_empowerlink
SET meses_consecutivos_oro = 0
WHERE meses_consecutivos_oro IS NULL;

ALTER TABLE public.equipo_empowerlink
  ALTER COLUMN meses_consecutivos_oro SET DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_nivel
  ON public.equipo_empowerlink (nivel);

-- 2) Tabla de solicitudes de cambio de nivel (aprobación de supervisor)
CREATE TABLE IF NOT EXISTS public.solicitudes_cambio_nivel (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre          text NOT NULL,
  email           text,
  nivel_actual    text NOT NULL,
  nivel_solicitado text NOT NULL CHECK (nivel_solicitado IN ('oro','plata','bronce')),
  motivo          text NOT NULL, -- 'plata_bajo_51' | 'bronce_sobre_60'
  horas_mes       numeric NOT NULL DEFAULT 0,
  estado          text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','aprobado','rechazado')),
  creado_at       timestamptz NOT NULL DEFAULT now(),
  resuelto_at     timestamptz,
  resuelto_por    uuid
);

ALTER TABLE public.solicitudes_cambio_nivel ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solicitudes_cambio_nivel_select_auth ON public.solicitudes_cambio_nivel;
CREATE POLICY solicitudes_cambio_nivel_select_auth
  ON public.solicitudes_cambio_nivel
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS solicitudes_cambio_nivel_insert_service ON public.solicitudes_cambio_nivel;
CREATE POLICY solicitudes_cambio_nivel_insert_service
  ON public.solicitudes_cambio_nivel
  FOR INSERT TO service_role
  WITH CHECK (true);

DROP POLICY IF EXISTS solicitudes_cambio_nivel_update_auth ON public.solicitudes_cambio_nivel;
CREATE POLICY solicitudes_cambio_nivel_update_auth
  ON public.solicitudes_cambio_nivel
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);

-- Evitar solicitudes pendientes duplicadas (mismo agente + mismo nivel destino)
CREATE UNIQUE INDEX IF NOT EXISTS solicitudes_cambio_nivel_pendiente_unique
  ON public.solicitudes_cambio_nivel (nombre, nivel_solicitado)
  WHERE estado = 'pendiente';

-- 3) Función de asignación mensual de niveles
CREATE OR REPLACE FUNCTION public.rpc_asignar_niveles_mensual()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_fecha_hoy    date := (now() AT TIME ZONE 'America/Caracas')::date;
  v_ultimo_dia   date := (date_trunc('month', v_fecha_hoy) + interval '1 month - 1 day')::date;
  v_mes_inicio   date := date_trunc('month', v_fecha_hoy)::date;
  v_mes_fin      date := v_ultimo_dia;
  resultado      jsonb;
  total_procesados   int := 0;
  total_oro          int := 0;
  total_plata        int := 0;
  total_bronce       int := 0;
  total_subieron     int := 0;
  total_bajaron      int := 0;
  total_solicitudes  int := 0;
  errores            text[] := '{}';
  agente_record      RECORD;
  horas_mes          numeric;
  nivel_actual       text;
  nivel_nuevo        text;
  meses_consecutivos int;
BEGIN
  -- Solo actúa el último día del mes (hora Caracas).
  -- pg_cron la invoca a diario; los demás días sale temprano.
  IF v_fecha_hoy IS DISTINCT FROM v_ultimo_dia THEN
    RETURN jsonb_build_object(
      'success', true,
      'skip', true,
      'razon', 'no es último día del mes',
      'fecha', v_fecha_hoy,
      'ultimo_dia_mes', v_ultimo_dia
    );
  END IF;

  FOR agente_record IN
    SELECT e.id, e.nombre, e.email, COALESCE(e.nivel, 'plata') AS nivel_actual,
           COALESCE(e.meses_consecutivos_oro, 0) AS meses_consecutivos_oro
    FROM public.equipo_empowerlink e
    WHERE COALESCE(e.origen, 'equipo') <> 'apply'
      AND e.nombre IS NOT NULL
      AND btrim(e.nombre) <> ''
  LOOP
    BEGIN
      -- Horas del mes en curso (daily_summary), unidas por email
      SELECT COALESCE(SUM(m.day_total_minutes)::numeric / 60, 0)
      INTO horas_mes
      FROM public.minute_scrapper m
      WHERE m.user_email = agente_record.email
        AND m.row_type = 'daily_summary'
        AND m.video_date >= v_mes_inicio
        AND m.video_date <= v_mes_fin;

      nivel_actual := COALESCE(agente_record.nivel_actual, 'plata');
      nivel_nuevo := nivel_actual;
      meses_consecutivos := COALESCE(agente_record.meses_consecutivos_oro, 0);

      -- Reglas automáticas
      IF nivel_actual = 'plata' AND horas_mes >= 115 THEN
        nivel_nuevo := 'oro';
        meses_consecutivos := 1;
        total_subieron := total_subieron + 1;
      ELSIF nivel_actual = 'oro' AND horas_mes >= 115 THEN
        -- Se mantiene oro y suma mes consecutivo para bono ($15 / $25)
        meses_consecutivos := meses_consecutivos + 1;
      ELSIF nivel_actual = 'oro' AND horas_mes < 101 THEN
        nivel_nuevo := 'plata';
        meses_consecutivos := 0;
        total_bajaron := total_bajaron + 1;
      END IF;

      -- Reglas que requieren aprobación de supervisor (no automáticas)
      IF nivel_actual = 'plata' AND horas_mes < 51 THEN
        INSERT INTO public.solicitudes_cambio_nivel
          (nombre, email, nivel_actual, nivel_solicitado, motivo, horas_mes)
        VALUES (agente_record.nombre, agente_record.email, 'plata', 'bronce',
                'plata_bajo_51', horas_mes)
        ON CONFLICT (nombre, nivel_solicitado) WHERE estado = 'pendiente' DO NOTHING;
        total_solicitudes := total_solicitudes + 1;
      ELSIF nivel_actual = 'bronce' AND horas_mes > 60 THEN
        INSERT INTO public.solicitudes_cambio_nivel
          (nombre, email, nivel_actual, nivel_solicitado, motivo, horas_mes)
        VALUES (agente_record.nombre, agente_record.email, 'bronce', 'plata',
                'bronce_sobre_60', horas_mes)
        ON CONFLICT (nombre, nivel_solicitado) WHERE estado = 'pendiente' DO NOTHING;
        total_solicitudes := total_solicitudes + 1;
      END IF;

      -- Aplicar cambio automático de nivel
      IF nivel_nuevo IS DISTINCT FROM nivel_actual THEN
        UPDATE public.equipo_empowerlink
        SET nivel = nivel_nuevo,
            meses_consecutivos_oro = meses_consecutivos,
            updated_at = now()
        WHERE id = agente_record.id;
      ELSIF nivel_actual = 'oro' AND nivel_nuevo = 'oro' AND horas_mes >= 115 THEN
        UPDATE public.equipo_empowerlink
        SET meses_consecutivos_oro = meses_consecutivos,
            updated_at = now()
        WHERE id = agente_record.id;
      END IF;

      -- Contadores de nivel resultante
      IF nivel_nuevo = 'oro' THEN total_oro := total_oro + 1;
      ELSIF nivel_nuevo = 'plata' THEN total_plata := total_plata + 1;
      ELSIF nivel_nuevo = 'bronce' THEN total_bronce := total_bronce + 1;
      END IF;

      total_procesados := total_procesados + 1;

    EXCEPTION WHEN OTHERS THEN
      errores := array_append(errores,
        format('Error con %s (%s): %s', agente_record.nombre, agente_record.email, SQLERRM));
    END;
  END LOOP;

  resultado := jsonb_build_object(
    'success', true,
    'fecha', v_fecha_hoy,
    'mes_inicio', v_mes_inicio,
    'mes_fin', v_mes_fin,
    'total_procesados', total_procesados,
    'oro', total_oro,
    'plata', total_plata,
    'bronce', total_bronce,
    'subieron_a_oro', total_subieron,
    'bajaron_a_plata', total_bajaron,
    'solicitudes_supervisor', total_solicitudes,
    'errores', errores
  );

  RETURN resultado;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.rpc_asignar_niveles_mensual() TO authenticated, service_role;

-- 4) Función para que el supervisor apruebe/rechace una solicitud de cambio de nivel
CREATE OR REPLACE FUNCTION public.rpc_aprobar_solicitud_nivel(
  p_id      uuid,
  p_aprobar boolean,
  p_por     uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  solicitud public.solicitudes_cambio_nivel%ROWTYPE;
  resultado jsonb;
BEGIN
  SELECT * INTO solicitud
  FROM public.solicitudes_cambio_nivel
  WHERE id = p_id AND estado = 'pendiente';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'solicitud_no_encontrada_o_ya_resuelta');
  END IF;

  IF p_aprobar THEN
    UPDATE public.equipo_empowerlink
    SET nivel = solicitud.nivel_solicitado,
        meses_consecutivos_oro = CASE
          WHEN solicitud.nivel_solicitado = 'oro' THEN 1
          ELSE 0
        END,
        updated_at = now()
    WHERE nombre = solicitud.nombre AND COALESCE(origen, 'equipo') <> 'apply';

    UPDATE public.solicitudes_cambio_nivel
    SET estado = 'aprobado', resuelto_at = now(), resuelto_por = p_por
    WHERE id = p_id;

    resultado := jsonb_build_object(
      'success', true,
      'accion', 'aprobado',
      'nombre', solicitud.nombre,
      'nivel_nuevo', solicitud.nivel_solicitado
    );
  ELSE
    UPDATE public.solicitudes_cambio_nivel
    SET estado = 'rechazado', resuelto_at = now(), resuelto_por = p_por
    WHERE id = p_id;

    resultado := jsonb_build_object(
      'success', true,
      'accion', 'rechazado',
      'nombre', solicitud.nombre,
      'nivel_solicitado', solicitud.nivel_solicitado
    );
  END IF;

  RETURN resultado;
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.rpc_aprobar_solicitud_nivel(uuid, boolean, uuid) TO authenticated;

-- 5) Consulta de agentes en riesgo de bronce (para aviso 5 días antes del cierre)
--    Devuelve agentes en plata con horas proyectadas < 51 al cierre del mes.
CREATE OR REPLACE FUNCTION public.rpc_agentes_riesgo_bronce()
RETURNS TABLE (
  nombre   text,
  email    text,
  nivel    text,
  horas_mes numeric,
  dias_restantes int,
  projection numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH hoy AS (
    SELECT (now() AT TIME ZONE 'America/Caracas')::date AS fecha,
           date_trunc('month', (now() AT TIME ZONE 'America/Caracas'))::date AS mes_inicio,
           (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')) + interval '1 month - 1 day')::date AS mes_fin
  ),
  horas AS (
    SELECT e.nombre, e.email, COALESCE(e.nivel, 'plata') AS nivel,
           COALESCE(SUM(m.day_total_minutes)::numeric / 60, 0) AS horas_mes
    FROM public.equipo_empowerlink e
    CROSS JOIN hoy
    LEFT JOIN public.minute_scrapper m
      ON m.user_email = e.email
     AND m.row_type = 'daily_summary'
     AND m.video_date >= hoy.mes_inicio
     AND m.video_date <= LEAST(hoy.fecha, hoy.mes_fin)
    WHERE COALESCE(e.origen, 'equipo') <> 'apply'
      AND e.nombre IS NOT NULL
      AND btrim(e.nombre) <> ''
    GROUP BY e.nombre, e.email, e.nivel
  ),
  proyeccion AS (
    SELECT nombre, email, nivel, horas_mes,
           (hoy.mes_fin - hoy.fecha) AS dias_restantes,
           -- Proyección lineal: horas actuales / días transcurridos * días del mes
           CASE
             WHEN hoy.fecha > hoy.mes_inicio THEN
               horas_mes / EXTRACT(day FROM (hoy.fecha - hoy.mes_inicio))::numeric * EXTRACT(day FROM hoy.mes_fin)::numeric
             ELSE horas_mes
           END AS projection
    FROM horas, hoy
  )
  SELECT nombre, email, nivel, horas_mes,
         dias_restantes::int, projection
  FROM proyeccion
  WHERE nivel = 'plata'
    AND projection < 51
  ORDER BY projection ASC;
$fn$;

GRANT EXECUTE ON FUNCTION public.rpc_agentes_riesgo_bronce() TO authenticated;

-- 6) pg_cron: ejecutar asignación mensual todos los días a las 23:00 Caracas (03:00 UTC).
--    La función internamente solo actúa si hoy es el último día del mes.
SELECT cron.schedule(
  'asignar-niveles-mensual',
  '0 3 * * *',   -- 03:00 UTC = 23:00 Caracas del día anterior (cubre el cierre de mes)
  $$ SELECT public.rpc_asignar_niveles_mensual(); $$
);

-- Para deshabilitar: SELECT cron.unschedule('asignar-niveles-mensual');
-- Para ver ejecuciones: SELECT * FROM cron.job_run_details WHERE jobname = 'asignar-niveles-mensual' ORDER BY start_time DESC LIMIT 10;

-- Comentarios de documentación
COMMENT ON COLUMN public.equipo_empowerlink.nivel IS
  'Nivel del agente: oro (tier 2), plata (tier 1, default), bronce (tier 0). Asignado por rpc_asignar_niveles_mensual el último día de cada mes.';
COMMENT ON COLUMN public.equipo_empowerlink.meses_consecutivos_oro IS
  'Meses consecutivos en nivel oro con 115h+. Define bono: $15 (2do mes) / $25 (3er mes+).';
COMMENT ON TABLE public.solicitudes_cambio_nivel IS
  'Solicitudes de cambio de nivel que requieren aprobación de supervisor (plata->bronce por bajo desempeño, bronce->plata por ascenso manual).';
