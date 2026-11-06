-- ============================================================================
-- Migration: ajuste manual en podio (horas -> dinero por tarifa)
--
-- Crea public.ajustes_manuales y la RPC get_podio_ajustes_manuales para que el
-- dashboard podio muestre, por agente y mes, un ajuste manual en HORAS que se
-- suma al pago del mes a la tarifa vigente.
--
-- Diseno:
--   * ajuste_manual_monto es en HORAS (numeric), no dinero.
--   * El dinero se calcula en el cliente: horas del ajuste + horas del mes,
--     luego calcPago() aplica la tarifa ($2.00 hasta 100h, $2.50 tras meta,
--     $3.3344 excedente).
--   * Filtro por mes calendario actual (zona Caracas): la RPC devuelve solo
--     ajustes cuya fecha cae en el mes actual.
--   * Vinculacion por nombre (cruza con equipo_empowerlink.nombre).
--   * RLS habilitado; SELECT para authenticated. Lectura publica via RPC
--     SECURITY DEFINER ejecutable por anon (mismo patron que
--     get_podio_equipo / get_equipo_count).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.ajustes_manuales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  ajuste_manual_monto numeric(6,2) NOT NULL DEFAULT 0,
  ajuste_manual_concepto text NOT NULL,
  ajuste_manual_fecha date NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.ajustes_manuales ENABLE ROW LEVEL SECURITY;

CREATE POLICY IF NOT EXISTS ajustes_manuales_select_authenticated
ON public.ajustes_manuales
FOR SELECT
TO authenticated
USING (true);

-- Nota: no hay politica para el rol anon sobre la tabla (queda inaccesible
-- directamente). La lectura publica se hace via RPC SECURITY DEFINER.

DROP FUNCTION IF EXISTS public.get_podio_ajustes_manuales(text);
CREATE OR REPLACE FUNCTION public.get_podio_ajustes_manuales(
  p_nombre text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  nombre text,
  ajuste_manual_monto numeric,
  ajuste_manual_concepto text,
  ajuste_manual_fecha date,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, nombre, ajuste_manual_monto, ajuste_manual_concepto,
         ajuste_manual_fecha, created_at, updated_at
  FROM public.ajustes_manuales
  WHERE (p_nombre IS NULL OR nombre = p_nombre)
    AND ajuste_manual_fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
    AND ajuste_manual_fecha <  (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp) + interval '1 month')::date
  ORDER BY ajuste_manual_fecha DESC, created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_ajustes_manuales(text) TO anon, authenticated;
