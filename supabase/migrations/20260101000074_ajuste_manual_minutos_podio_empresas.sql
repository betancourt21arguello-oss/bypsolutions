-- ============================================================================
-- Migration: ajuste manual en MINUTOS para podio/empresas
--
-- Agrega columna ajuste_manual_minutos a public.ajustes_manuales (tabla ya
-- creada por la migracion 0070, que usa ajuste_manual_monto en HORAS para el
-- podio de agentes). Esta migracion solo ADICIONA la columna de MINUTOS y una
-- RPC para escribir, sin tocar lo existente, para no romper el podio de
-- agentes (aitrainer/podio).
--
-- Diseno:
--   * ajuste_manual_minutos es en MINUTOS (numeric), default 0.
--   * Vinculacion por nombre (cruza con el nombre/persona de podio_comercios).
--   * Una fila por nombre y mes calendario (zona Caracas). guardar_ajuste_manual_podio
--     actualiza la fila existente del mes o inserta una nueva.
--   * Lectura via get_podio_ajustes_manuales (ya existe; se extiende para devolver
--     tambien ajuste_manual_minutos).
--   * Las RPC son SECURITY DEFINER y se otorgan a anon + authenticated (mismo
--     patron que get_podio_ajustes_manuales), así el frontend de podio-empresas
--     (clave anon, sin login) puede leer y escribir.
-- ============================================================================

ALTER TABLE public.ajustes_manuales
  ADD COLUMN IF NOT EXISTS ajuste_manual_minutos numeric(6,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.ajustes_manuales.ajuste_manual_minutos IS
  'Ajuste manual en MINUTOS para podio/empresas. Se suma a las horas del scraper antes de calcular el pago. Default 0.';

-- Extender la RPC de lectura para que tambien devuelva los minutos (ademas de
-- las horas existentes, que sigue siendo usada por el podio de agentes).
DROP FUNCTION IF EXISTS public.get_podio_ajustes_manuales(text);
CREATE OR REPLACE FUNCTION public.get_podio_ajustes_manuales(
  p_nombre text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  nombre text,
  ajuste_manual_monto numeric,
  ajuste_manual_minutos numeric,
  ajuste_manual_concepto text,
  ajuste_manual_fecha date,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, nombre, ajuste_manual_monto, ajuste_manual_minutos,
         ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at
  FROM public.ajustes_manuales
  WHERE (p_nombre IS NULL OR nombre = p_nombre)
    AND ajuste_manual_fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
    AND ajuste_manual_fecha <  (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp) + interval '1 month')::date
  ORDER BY ajuste_manual_fecha DESC, created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_ajustes_manuales(text) TO anon, authenticated;

-- RPC para guardar/actualizar el ajuste manual de minutos de una persona.
-- SECURITY DEFINER: saltea RLS (la tabla no tiene politica de escritura para
-- anon/autenticated). Ejecutable por anon + authenticated.
DROP FUNCTION IF EXISTS public.guardar_ajuste_manual_podio(text, numeric, text, date);
CREATE OR REPLACE FUNCTION public.guardar_ajuste_manual_podio(
  p_nombre text,
  p_minutos numeric DEFAULT 0,
  p_concepto text DEFAULT 'Ajuste manual minutos (podio empresas)',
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
    SET ajuste_manual_minutos = p_minutos,
        ajuste_manual_concepto = p_concepto,
        ajuste_manual_fecha = v_fecha,
        updated_at = now()
    WHERE id = v_existing;
  ELSE
    INSERT INTO public.ajustes_manuales (
      nombre, ajuste_manual_minutos, ajuste_manual_concepto, ajuste_manual_fecha,
      created_at, updated_at
    ) VALUES (
      p_nombre, p_minutos, p_concepto, v_fecha, now(), now()
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.guardar_ajuste_manual_podio(text, numeric, text, date) TO anon, authenticated;
