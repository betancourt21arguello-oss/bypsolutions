-- ============================================================================
-- Migration: snapshots diarios para la RACHA SEMANAL del podio
--
-- Por qué una RPC y no lectura directa:
--   public.equipo_snapshot tiene RLS ENABLED y NO tiene ninguna policy. El podio
--   es una página pública que consulta con la clave ANON, así que un
--   .from('equipo_snapshot') devolvería 0 filas (HTTP 200, sin error visible).
--   Se expone únicamente (nombre, fecha, horas_aprobadas) vía SECURITY DEFINER,
--   igual que get_podio_equipo() / get_podio_recruits().
--
-- Semántica verificada en producción (proyecto gqairkxdsezjodrlvsue):
--   * 1 fila por agente y día; el exportador corre ~01:13 hora Caracas.
--   * horas_aprobadas es el ACUMULADO DEL MES en ese momento (text), no el dato
--     del día. Ej. Brandy: 0 → 1.3 → 2.8 → 6.5 → 8.2.
--   * Por eso la racha semanal se calcula por DIFERENCIA entre los bordes de
--     semana (lunes 01:13 ≈ cierre del domingo 20:00), nunca sumando la columna.
--
-- El frontend usa equipo_empowerlink (valor en vivo) para el cierre de la
-- semana en curso y para la semana que acaba de cerrar, y estos snapshots para
-- reconstruir las semanas anteriores (verdes y racha consecutiva).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_podio_snapshots(p_dias integer DEFAULT 60)
RETURNS TABLE (
  nombre          text,
  fecha           date,
  horas_aprobadas text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.nombre,
         s.fecha,
         s.horas_aprobadas
  FROM public.equipo_snapshot s
  -- p_dias acotado: evita payloads enormes si alguien llama con 100000.
  WHERE s.fecha >= (CURRENT_DATE - LEAST(GREATEST(COALESCE(p_dias, 60), 7), 400))
  ORDER BY s.nombre, s.fecha;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_snapshots(integer) TO anon, authenticated;
