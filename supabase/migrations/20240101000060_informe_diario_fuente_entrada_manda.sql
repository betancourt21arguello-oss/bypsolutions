-- ===========================================================================
-- 20240101000060_informe_diario_fuente_entrada_manda.sql
--
-- QUE CORRIGE
--   El parser del portal ya separa el CHECK-IN del CHECK-OUT (ver
--   aitrainer/informediario/src/lib/checkin.ts): dentro de un mismo pegado la
--   entrada siempre gana, y la salida se guarda con fuente
--   'whatsapp_salida' para que no entre al grupo "proyecto N horas" (metida ahi
--   inflaria el % de cumplimiento: sumaria al numerador sin sumar al
--   denominador).
--
--   Faltaba el otro lado: ACROSS pegados. Las columnas de datos ya estaban
--   protegidas por COALESCE desde la migracion 57 (un re-pegado mas pobre no
--   borra horas), pero `fuente` se sobrescribia siempre:
--
--       1) 08:00  pego el bloque     -> fila (fecha,'Maite') fuente='whatsapp'
--                                          horas_proyectadas = 4
--       2) 21:30 pego solo su CHECK-OUT -> fuente pasa a 'whatsapp_salida'
--                                          horas_proyectadas sigue en 4 (COALESCE)
--
--   Quedaba una fila incoherente: horas proyectadas 4 pero `tieneCheckin = false`
--   (vease esFilaSalida en metricas.ts). La tarjeta de Maite perdia el check-in
--   y el KPI de cumplimiento dejaba de contarla en "proyectado" con las 4 horas
--   siguen a la vista. El dato no se borraba, pero el informe contaba distinto
--   de lo que mostraba.
--
--   La regla que se impone es la MISMA del parser, para que las dos copias no
--   puedan discrepar: la ENTRADA manda sobre la SALIDA, en cualquier orden. La
--   salida solo gana si nunca hubo una entrada.
--
--   Idempotente: CREATE OR REPLACE, no toca datos.
-- ===========================================================================

DROP FUNCTION IF EXISTS public.upsert_informe_checkins(date, jsonb);
CREATE FUNCTION public.upsert_informe_checkins(
  p_fecha date,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = public
AS $fn$
DECLARE
  v_hoy        date := (now() AT TIME ZONE 'America/Caracas')::date;
  v_item       jsonb;
  v_raw        text;
  v_canon      text;
  v_horas_raw  text;
  v_horas      numeric(5,2);
  v_tareas_raw text;
  v_tareas     integer;
  v_fuente     text;
  v_guardados  integer := 0;
  v_ignorados  jsonb := '[]'::jsonb;
  v_detalle    jsonb := '[]'::jsonb;
BEGIN
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'p_fecha es obligatoria';
  END IF;

  IF p_fecha < (v_hoy - 15) OR p_fecha > (v_hoy + 1) THEN
    RAISE EXCEPTION 'Fecha fuera de rango: % (hoy en Caracas: %)', p_fecha, v_hoy;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items debe ser un arreglo JSON';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_raw   := NULLIF(btrim(COALESCE(v_item ->> 'recolector_raw',
                                     v_item ->> 'agente', '')), '');
    v_canon := public._informe_agente_canonico(COALESCE(v_item ->> 'agente', v_raw));

    IF v_canon IS NULL THEN
      v_ignorados := v_ignorados || jsonb_build_object(
        'entrada', COALESCE(v_raw, v_item::text),
        'motivo',  'sin_agente_en_equipo');
      CONTINUE;
    END IF;

    v_horas_raw := NULLIF(btrim(COALESCE(v_item ->> 'horas_proyectadas', '')), '');
    v_horas := NULL;
    IF v_horas_raw IS NOT NULL THEN
      BEGIN
        v_horas := v_horas_raw::numeric;
      EXCEPTION WHEN others THEN
        v_horas := NULL;
      END;
      -- Fuera del CHECK de la tabla: se guarda NULL y se sigue. Se acota aca
      -- para no reventar el lote completo con un parseo malo.
      IF v_horas IS NOT NULL AND (v_horas < 0 OR v_horas > 24) THEN
        v_horas := NULL;
      END IF;
    END IF;

    v_tareas_raw := NULLIF(btrim(COALESCE(v_item ->> 'tareas_proyectadas', '')), '');
    v_tareas := NULL;
    IF v_tareas_raw IS NOT NULL THEN
      BEGIN
        v_tareas := floor(v_tareas_raw::numeric)::integer;
      EXCEPTION WHEN others THEN
        v_tareas := NULL;
      END;
      IF v_tareas IS NOT NULL AND v_tareas < 0 THEN
        v_tareas := NULL;
      END IF;
    END IF;

    v_fuente := COALESCE(NULLIF(btrim(COALESCE(v_item ->> 'fuente', '')), ''), 'whatsapp');

    INSERT INTO public.informe_diario AS d (
      fecha, agente, recolector_raw, hora_inicio,
      horas_proyectadas, tareas_proyectadas, checkin_at, fuente
    )
    VALUES (
      p_fecha,
      v_canon,
      v_raw,
      NULLIF(btrim(COALESCE(v_item ->> 'hora_inicio', '')), ''),
      v_horas,
      v_tareas,
      now(),
      v_fuente
    )
    ON CONFLICT (fecha, agente) DO UPDATE SET
      recolector_raw     = COALESCE(EXCLUDED.recolector_raw,     d.recolector_raw),
      hora_inicio        = COALESCE(EXCLUDED.hora_inicio,        d.hora_inicio),
      horas_proyectadas  = COALESCE(EXCLUDED.horas_proyectadas,  d.horas_proyectadas),
      tareas_proyectadas = COALESCE(EXCLUDED.tareas_proyectadas, d.tareas_proyectadas),
      checkin_at         = COALESCE(d.checkin_at, EXCLUDED.checkin_at),
      -- Unica columna que cambia respecto a la migracion 57: la entrada gana
      -- sobre la salida pase lo que pase. La salida solo se queda si la fila
      -- nunca tuvo una entrada.
      fuente             = CASE
                            WHEN EXCLUDED.fuente <> 'whatsapp_salida' THEN EXCLUDED.fuente
                            ELSE d.fuente
                          END;

    v_guardados := v_guardados + 1;
    v_detalle := v_detalle || jsonb_build_object(
      'agente',             v_canon,
      'horas_proyectadas',  v_horas,
      'tareas_proyectadas', v_tareas);
  END LOOP;

  RETURN jsonb_build_object(
    'ok',        true,
    'fecha',     p_fecha,
    'guardados', v_guardados,
    'ignorados', v_ignorados,
    'detalle',   v_detalle);
END;
$fn$;

-- Mismos permisos que la version de la migracion 57: el portal es publico.
-- Para exigir sesion de supervisor, cambiar a TO authenticated (ver la seccion 7
-- del README de aitrainer/informediario).
GRANT EXECUTE ON FUNCTION public.upsert_informe_checkins(date, jsonb) TO anon, authenticated;
