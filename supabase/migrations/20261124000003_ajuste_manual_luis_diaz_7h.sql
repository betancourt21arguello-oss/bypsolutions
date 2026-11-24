-- ============================================================================
-- Ajuste manual de Luis Diaz (noviembre 2026): total 7.0 h
--
-- Antes: 2.7 h ("Error de codigo") en ajustes_manuales.
-- Ahora: 7.0 h (2.7 h originales + 4.3 h adicionales), solo para el mes en
-- curso. Se actualiza tambien ajuste_manual_minutos (podio/empresas) para que
-- ambas vistas queden consistentes: 7 h = 420 min.
--
-- No toca a ningun otro agente ni ningun otro mes.
-- ============================================================================

DO $$
DECLARE
  v_id uuid;
  v_concepto text := 'Ajuste manual acumulado Nov-2026: 2.7h original + 4.3h adicional = 7.0h';
BEGIN
  SELECT id INTO v_id
  FROM public.ajustes_manuales
  WHERE nombre = 'Luis Diaz'
    AND ajuste_manual_fecha >= DATE '2026-11-01'
    AND ajuste_manual_fecha <  DATE '2026-12-01'
  ORDER BY ajuste_manual_fecha DESC, created_at DESC
  LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (
      nombre, ajuste_manual_monto, ajuste_manual_minutos,
      ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at
    ) VALUES (
      'Luis Diaz', 7.0, 420,
      v_concepto, DATE '2026-11-24', now(), now()
    );
  ELSE
    UPDATE public.ajustes_manuales
    SET ajuste_manual_monto = 7.0,
        ajuste_manual_minutos = 420,
        ajuste_manual_concepto = v_concepto,
        updated_at = now()
    WHERE id = v_id;
  END IF;
END;
$$;
