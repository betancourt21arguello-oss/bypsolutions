-- ============================================================================
-- Ajuste manual de Yalimar Hernandez (noviembre 2026): 9.5 h
--
-- Concepto: "mes anterior" (horas pendientes del mes anterior, pagadas en el
-- mes en curso). Se cargan 9.5 h a $2/h = $19.00.
--
-- Va solo para el mes en curso (America/Caracas): get_podio_ajustes_manuales
-- filtra por el mes calendario de ajuste_manual_fecha. Se escribe tambien
-- ajuste_manual_minutos (podio/empresas) para que ambas vistas queden
-- consistentes: 9.5 h = 570 min.
--
-- Idempotente: actualiza la fila del mes si ya existe, si no la inserta.
-- No toca a ningun otro agente ni ningun otro mes.
-- ============================================================================

DO $$
DECLARE
  v_id uuid;
  v_concepto text := 'Mes anterior (9.5h x $2)';
BEGIN
  SELECT id INTO v_id
  FROM public.ajustes_manuales
  WHERE nombre = 'Yalimar Hernandez'
    AND ajuste_manual_fecha >= DATE '2026-11-01'
    AND ajuste_manual_fecha <  DATE '2026-12-01'
  ORDER BY ajuste_manual_fecha DESC, created_at DESC
  LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (
      nombre, ajuste_manual_monto, ajuste_manual_minutos,
      ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at
    ) VALUES (
      'Yalimar Hernandez', 9.5, 570,
      v_concepto, DATE '2026-11-25', now(), now()
    );
  ELSE
    UPDATE public.ajustes_manuales
    SET ajuste_manual_monto = 9.5,
        ajuste_manual_minutos = 570,
        ajuste_manual_concepto = v_concepto,
        ajuste_manual_fecha = DATE '2026-11-25',
        updated_at = now()
    WHERE id = v_id;
  END IF;
END;
$$;
