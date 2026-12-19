-- Binance IDs por persona para la columna "Método de pago" de Finanzas
-- (/portal-app/admin). Une Tier 1 (equipo_empowerlink) y Tier 2 (equipo_tier2)
-- porque el roster del podio fusiona ambas tablas; el frontend cruza por
-- nombre normalizado y por correo de las cuentas vinculadas.
CREATE OR REPLACE FUNCTION public.get_podio_binance_ids()
RETURNS TABLE(nombre text, email text, binance_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
  SELECT
    x.nombre,
    x.email,
    x.binance_id
  FROM (
    SELECT
      btrim(e.nombre) AS nombre,
      lower(btrim(coalesce(e.email, e.correo_institucional, ''))) AS email,
      btrim(e.binance_id) AS binance_id,
      e.updated_at
    FROM public.equipo_empowerlink e
    WHERE e.nombre IS NOT NULL
      AND btrim(e.nombre) <> ''
      AND e.binance_id IS NOT NULL
      AND btrim(e.binance_id) <> ''
    UNION ALL
    SELECT
      btrim(coalesce(t.full_name, t.email)) AS nombre,
      lower(btrim(coalesce(t.email, ''))) AS email,
      btrim(t.binance_id) AS binance_id,
      t.updated_at
    FROM public.equipo_tier2 t
    WHERE t.status = 'complete'
      AND t.binance_id IS NOT NULL
      AND btrim(t.binance_id) <> ''
  ) x
  WHERE x.nombre <> ''
  ORDER BY x.nombre, x.updated_at DESC;
$fn$;

REVOKE ALL ON FUNCTION public.get_podio_binance_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_podio_binance_ids() TO authenticated, service_role;

COMMENT ON FUNCTION public.get_podio_binance_ids() IS
  'Binance IDs (Tier 1 + Tier 2) para mostrar el método de pago en Finanzas del portal admin.';
