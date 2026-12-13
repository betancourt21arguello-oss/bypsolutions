-- =============================================================================
-- 20261213000002: Tope infalible de tarifa en pagos_override_mensuales
-- =============================================================================
-- PROBLEMA (reportado con Luis Diaz, dic-2026):
--   La fila id 4469e3f1 forzaba tramo1_tarifa = tramo2_tarifa = 3.50 para
--   'Luis Diaz' en mes = '2026-12' con el concepto "PODIO noviembre 2026:
--   72.5 h a $3.50/h = $253.75". La RPC get_podio_pago_overrides() devuelve
--   las filas activas del mes calendario, asi que en DICIEMBRE el podio le
--   mostraba $3.50/h con ~25h acumuladas — cuando la ley de tarifas exige
--   101h para $3.50/h. La tabla se habia usado como "registro del pago de
--   noviembre" en vez de "tarifa especial del mes en curso".
--
--   El mismo lote mal archivado (concepto 'PODIO noviembre%' en mes
--   '2026-12') tambien pisaba Anastasia ($3.00), Liliana ($2.50) y Carlene
--   ($2.00) en diciembre.
--
-- ARREGLO EN CAPAS:
--   1. DATOS: se desactivan las 4 filas del lote 'PODIO noviembre' en
--      2026-12 (idempotente). El podio vuelve al tramo de horas al instante,
--      incluso con el bundle viejo ya desplegado.
--   2. CODO DE LECTURA (aitrainer/podio/src/utils/neon.ts, getPago): todo
--      override se recorta al tramo que las horas del mes ya ganaron
--      (getTarifaTier2(totalHoras, periodo)). Ninguna superficie de display
--      ni de pago del podio puede superar la tarifa legal.
--   3. CODO DE ESCRITA (esta migracion): CHECK que prohibe guardar tarifas
--      fuera de rango (> 3.50 = maximo legal del sistema, o <= 0, o
--      tramo1_horas <= 0 — condiciones que el cliente ya ignora).
--
-- Richard (2026-11) y Francis (2026-11/2026-12) quedan intactos: sus
-- tarifas no superan el techo absoluto y el recorte por horas los respeta.
-- =============================================================================

-- 1) Desactiva el lote mal archivado (solo el mes en curso 2026-12; las
--    filas de 2026-11 ya son inertes porque la RPC filtra el mes actual).
UPDATE public.pagos_override_mensuales
   SET activo = false,
       updated_at = now()
 WHERE activo
   AND mes = '2026-12'
   AND concepto LIKE 'PODIO noviembre%';

COMMENT ON TABLE public.pagos_override_mensuales IS
  'Excepcion de pago por persona y mes: las primeras tramo1_horas se pagan a tramo1_tarifa y el resto a tramo2_tarifa. LEY INFALIBLE: el podio recorta estas tarifas al tramo que las horas del mes ya ganaron (getPago en utils/neon.ts, tope = getTarifaTier2) y el CHECK pagos_override_tarifa_tope_chk prohibe guardar mas de $3.50/h. Un override jamas puede mostrar ni pagar una tarifa que las horas no han ganado ($3.50 exige 101h).';

-- 2) Codo de escritura: rangos legales absolutos.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'pagos_override_tarifa_tope_chk'
       AND conrelid = 'public.pagos_override_mensuales'::regclass
  ) THEN
    ALTER TABLE public.pagos_override_mensuales
      ADD CONSTRAINT pagos_override_tarifa_tope_chk
      CHECK (
        tramo1_horas > 0
        AND tramo1_tarifa > 0
        AND tramo2_tarifa > 0
        AND tramo1_tarifa <= 3.50
        AND tramo2_tarifa <= 3.50
      );
  END IF;
END $$;

COMMENT ON CONSTRAINT pagos_override_tarifa_tope_chk ON public.pagos_override_mensuales IS
  'Tarifa maxima legal: $3.50/h (tramo 101+). El recorte al tramo de horas lo hace getPago; este CHECK impide persistir tarifas fuera de rango.';
