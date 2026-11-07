-- Función para actualizar estado de agentes basado en horas de grabación
-- Se ejecuta diariamente via pg_cron
-- Regla:
--   - "activo": si el agente tuvo >= 1 hora de grabación en los últimos 7 días
--   - "inactivo": si el agente tuvo 0 horas de grabación por 7 días consecutivos

CREATE OR REPLACE FUNCTION rpc_actualizar_estado_agentes()
RETURNS jsonb AS $$
DECLARE
  agente_record RECORD;
  horas_hoy numeric;
  horas_ultimos_7_dias numeric;
  dias_sin_grabacion int;
  resultado jsonb;
  total_actualizados int := 0;
  total_activados int := 0;
  total_inactivados int := 0;
  errores text[] := '{}';
BEGIN
  -- Obtener todos los agentes con estado actual (tabla agents)
  FOR agente_record IN
    SELECT name as nombre, COALESCE(estado, 'pendiente') as estado_actual
    FROM agents
    WHERE estado IS NOT NULL
  LOOP
    BEGIN
      -- Calcular horas de grabación de hoy (zona horaria Caracas UTC-4)
      SELECT COALESCE(SUM(minutos)::numeric / 60, 0)
      INTO horas_hoy
      FROM get_minute_dia((CURRENT_DATE AT TIME ZONE 'UTC-4')::date)
      WHERE user_label = agente_record.nombre;

      -- Calcular horas de grabación de los últimos 7 días
      SELECT COALESCE(SUM(minutos)::numeric / 60, 0)
      INTO horas_ultimos_7_dias
      FROM get_minute_dia((CURRENT_DATE AT TIME ZONE 'UTC-4')::date - interval '6 days')
      WHERE user_label = agente_record.nombre;

      -- Contar días consecutivos sin grabación (hacia atrás desde hoy)
      dias_sin_grabacion := 0;
      FOR i IN 0..13 LOOP
        SELECT COALESCE(SUM(minutos)::numeric / 60, 0)
        INTO horas_hoy
        FROM get_minute_dia((CURRENT_DATE AT TIME ZONE 'UTC-4')::date - interval '1 day' * i)
        WHERE user_label = agente_record.nombre;

        IF horas_hoy = 0 THEN
          dias_sin_grabacion := dias_sin_grabacion + 1;
        ELSE
          EXIT;
        END IF;
      END LOOP;

      -- Determinar nuevo estado
      IF horas_ultimos_7_dias > 0 THEN
        -- Tiene al menos 1 hora en los últimos 7 días -> activo
        IF agente_record.estado_actual != 'activo' THEN
          UPDATE agents
          SET estado = 'activo', updated_at = NOW()
          WHERE name = agente_record.nombre;
          total_activados := total_activados + 1;
          total_actualizados := total_actualizados + 1;
        END IF;
      ELSIF dias_sin_grabacion >= 7 THEN
        -- 7+ días consecutivos sin grabación -> inactivo
        IF agente_record.estado_actual != 'inactivo' THEN
          UPDATE agents
          SET estado = 'inactivo', updated_at = NOW()
          WHERE name = agente_record.nombre;
          total_inactivados := total_inactivados + 1;
          total_actualizados := total_actualizados + 1;
        END IF;
      END IF;

    EXCEPTION WHEN OTHERS THEN
      errores := array_append(errores, format('Error con %s: %s', agente_record.nombre, SQLERRM));
    END;
  END LOOP;

  resultado := jsonb_build_object(
    'success', true,
    'total_actualizados', total_actualizados,
    'activados', total_activados,
    'inactivados', total_inactivados,
    'errores', errores
  );

  RETURN resultado;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to anon and authenticated roles
GRANT EXECUTE ON FUNCTION rpc_actualizar_estado_agentes() TO anon, authenticated;

-- Configurar pg_cron para ejecutar diariamente a las 03:00 hora Caracas (07:00 UTC)
-- Nota: pg_cron usa UTC, así que 03:00 Caracas = 07:00 UTC
SELECT cron.schedule(
  'actualizar-estado-agentes-diario',
  '0 7 * * *',  -- 07:00 UTC = 03:00 Caracas
  $$ SELECT rpc_actualizar_estado_agentes(); $$
);

-- Para deshabilitar el cron:
-- SELECT cron.unschedule('actualizar-estado-agentes-diario');

-- Para ver jobs programados:
-- SELECT * FROM cron.job;

-- Para ver ejecuciones:
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 10;