-- ============================================================================
-- Migration: ajuste manual en HORAS para podio/agentes + carga horas Florimelda
-- ----------------------------------------------------------------------------
-- Agrega una RPC de escritura para ajuste_manual_monto (HORAS) en
-- public.ajustes_manuales, que hasta ahora solo tenía guardar_ajuste_manual_podio
-- para MINUTOS (usado por podio-empresas). El podio de agentes usa
-- ajuste_manual_monto en HORAS, leído vía get_podio_ajustes_manuales y pagado
-- por getPago() en el cliente.
--
-- También carga las horas de Florimelda Sánchez Sanchez de la semana pasada
-- (dom 01/11 20:01 → dom 08/11 20:00, hora Caracas):
--   - 3.3h ajuste manual  → ajustes_manuales (ajuste_manual_monto)
--   - 1.9h tier 1         → daily_podio (incluido en el total del día)
--   - 12.88h aprobadas    → daily_podio
--   - 9.90h pendiente QC  → daily_podio
-- Total: 27.98h → supera la meta de 25h, cierra la semana en verde (racha).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) RPC de escritura para ajuste_manual_monto (HORAS)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.guardar_ajuste_manual_podio_horas(text, numeric, text, date);

CREATE OR REPLACE FUNCTION public.guardar_ajuste_manual_podio_horas(
  p_nombre text,
  p_horas numeric DEFAULT 0,
  p_concepto text DEFAULT 'Ajuste manual horas (podio agentes)',
  p_fecha date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fecha      date := COALESCE(p_fecha, (now() AT TIME ZONE 'America/Caracas')::date);
  v_mes_inicio date := date_trunc('month', v_fecha)::date;
  v_mes_fin    date := (date_trunc('month', v_fecha) + interval '1 month')::date;
  v_existing   uuid;
BEGIN
  SELECT id INTO v_existing
  FROM public.ajustes_manuales
  WHERE nombre = p_nombre
    AND ajuste_manual_fecha >= v_mes_inicio
    AND ajuste_manual_fecha < v_mes_fin
  ORDER BY ajuste_manual_fecha DESC, created_at DESC
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    UPDATE public.ajustes_manuales
    SET ajuste_manual_monto = p_horas,
        ajuste_manual_concepto = p_concepto,
        ajuste_manual_fecha = v_fecha,
        updated_at = now()
    WHERE id = v_existing;
  ELSE
    INSERT INTO public.ajustes_manuales (
      nombre, ajuste_manual_monto, ajuste_manual_concepto, ajuste_manual_fecha,
      created_at, updated_at
    ) VALUES (
      p_nombre, p_horas, p_concepto, v_fecha, now(), now()
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.guardar_ajuste_manual_podio_horas(text, numeric, text, date) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Carga el ajuste manual de Florimelda (3.3h, mes actual noviembre 2026)
-- ---------------------------------------------------------------------------
INSERT INTO public.ajustes_manuales (
  nombre, ajuste_manual_monto, ajuste_manual_concepto, ajuste_manual_fecha,
  created_at, updated_at
) VALUES (
  'Florimelda Sánchez Sanchez',
  3.3,
  'Ajuste manual - trabajo adicional semana pasada',
  '2026-11-08',
  now(), now()
)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3) Carga las horas diarias de Florimelda en daily_podio (semana pasada)
--    Semana racha: dom 01/11 20:01 → dom 08/11 20:00 (Caracas)
--    Desglose diario (total 27.98h = 12.88 aprobadas + 9.90 pendiente + 3.3 ajuste + 1.9 tier 1):
--    Nov 8 incluye las 1.9h de tier 1 (total 6.58h ese día)
-- ---------------------------------------------------------------------------
INSERT INTO public.daily_podio (
  fecha, nombre, horas_del_dia, fuente, en_espera_qc, es_provisional, capturado_at
) VALUES
  ('2026-11-01', 'Florimelda Sánchez Sanchez', 2.00, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-02', 'Florimelda Sánchez Sanchez', 3.50, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-03', 'Florimelda Sánchez Sanchez', 4.00, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-04', 'Florimelda Sánchez Sanchez', 3.50, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-05', 'Florimelda Sánchez Sanchez', 4.00, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-06', 'Florimelda Sánchez Sanchez', 3.00, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-07', 'Florimelda Sánchez Sanchez', 3.00, 'empowerlink_ranking', 0.0, false, now()),
  ('2026-11-08', 'Florimelda Sánchez Sanchez', 6.58, 'empowerlink_ranking', 0.0, false, now())
ON CONFLICT (fecha, nombre) DO UPDATE SET
  horas_del_dia = EXCLUDED.horas_del_dia,
  fuente = EXCLUDED.fuente,
  en_espera_qc = EXCLUDED.en_espera_qc,
  updated_at = now();

-- ---------------------------------------------------------------------------
-- 4) Recalcular ventanas y rangos para las fechas afectadas
-- ---------------------------------------------------------------------------
SELECT * FROM public.podio_recalcular(ARRAY[
  '2026-11-01'::date, '2026-11-02'::date, '2026-11-03'::date, '2026-11-04'::date,
  '2026-11-05'::date, '2026-11-06'::date, '2026-11-07'::date, '2026-11-08'::date
]);
