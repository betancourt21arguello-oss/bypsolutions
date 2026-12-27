-- La App de agentes guarda solo los totales del mes, no el detalle de las sesiones.
BEGIN;

CREATE TABLE public.podio_minute_monthly (
  nombre text NOT NULL,
  mes date NOT NULL CHECK (extract(day FROM mes) = 1),
  recorded_hours numeric NOT NULL CHECK (recorded_hours >= 0),
  approved_hours numeric NOT NULL CHECK (approved_hours >= 0),
  rejected_hours numeric NOT NULL CHECK (rejected_hours >= 0),
  pending_hours numeric NOT NULL CHECK (pending_hours >= 0),
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (nombre, mes)
);
ALTER TABLE public.podio_minute_monthly ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.podio_minute_monthly FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.podio_minute_monthly TO service_role;

CREATE FUNCTION public.get_podio_minute_month(p_nombre text, p_mes date)
RETURNS TABLE (
  recorded_hours numeric, approved_hours numeric, rejected_hours numeric,
  pending_hours numeric, synced_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT s.recorded_hours, s.approved_hours, s.rejected_hours, s.pending_hours, s.synced_at
  FROM public.podio_minute_monthly s
  WHERE s.nombre = lower(btrim(p_nombre)) AND s.mes = p_mes
    AND EXISTS (
      SELECT 1 FROM public.get_podio_equipo() e
      WHERE lower(btrim(e.nombre)) = s.nombre
    );
$$;
REVOKE ALL ON FUNCTION public.get_podio_minute_month(text, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_podio_minute_month(text, date) TO anon, authenticated;

COMMIT;
