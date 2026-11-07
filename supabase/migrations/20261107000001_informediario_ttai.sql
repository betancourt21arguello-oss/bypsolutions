-- ============================================================================
-- Migration: Snapshots diarios TTAI para Tier 1 (Informe Diario)
--
-- POR QUE
--   El informe diario (aitrainer/informediario) actualmente lee datos de
--   podio_hoy (portal propio) y check-ins de WhatsApp. No tiene una fuente
--   directa de TTAI para Tier 1.
--
--   Con esta tabla, un cron cada 60 min llama a la Edge Function
--   tier1-informe-diario, que consume GET /api/v1/partner/contributors/daily
--   y guarda aqui el snapshot de cada agente que tuvo movimiento ese dia.
--
--   login_activo = (submitted_hours > 0) indica que el agente "grabó" (hizo
--   login y subio horas) ese dia segun TTAI.
--
--   Se puede consultar dias pasados pasando el parametro `fecha` a la
--   Edge Function, o leyendo la tabla directamente via RPC.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.informediario_ttai (
  id                  bigserial PRIMARY KEY,
  email_agente        text NOT NULL,
  nombre              text,
  fecha               date NOT NULL,
  login_activo        boolean NOT NULL DEFAULT false,
  horas_enviadas      numeric(8,2),
  horas_aprobadas     numeric(8,2),
  horas_acumuladas    numeric(8,2),
  horas_pendientes    numeric(8,2),
  horas_rechazadas    numeric(8,2),
  uploads             integer,
  synced_at           timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.informediario_ttai IS
  'Snapshots diarios TTAI para Tier 1 (Informe Diario). Cada fila = un agente en una fecha donde hubo movimiento.';

COMMENT ON COLUMN public.informediario_ttai.login_activo IS
  'TRUE si submitted_hours > 0: el agente hizo login y subio horas ese dia.';

CREATE UNIQUE INDEX IF NOT EXISTS informediario_ttai_agente_fecha_key
  ON public.informediario_ttai (email_agente, fecha);

CREATE INDEX IF NOT EXISTS informediario_ttai_fecha_idx
  ON public.informediario_ttai (fecha DESC);

CREATE INDEX IF NOT EXISTS informediario_ttai_email_idx
  ON public.informediario_ttai (email_agente);

ALTER TABLE public.informediario_ttai ENABLE ROW LEVEL SECURITY;

-- RPC publica para leer el informe diario (anon puede consultar)
CREATE OR REPLACE FUNCTION public.get_informediario_ttai(
  p_desde date DEFAULT (now() AT TIME ZONE 'America/Caracas')::date - 7,
  p_hasta date DEFAULT (now() AT TIME ZONE 'America/Caracas')::date
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'email_agente', email_agente,
        'nombre', nombre,
        'fecha', fecha,
        'login_activo', login_activo,
        'horas_enviadas', horas_enviadas,
        'horas_aprobadas', horas_aprobadas,
        'horas_acumuladas', horas_acumuladas,
        'horas_pendientes', horas_pendientes,
        'horas_rechazadas', horas_rechazadas,
        'uploads', uploads
      )
      ORDER BY email_agente, fecha
    ),
    '[]'::jsonb
  )
  FROM public.informediario_ttai
  WHERE fecha >= p_desde AND fecha <= p_hasta;
$$;

GRANT EXECUTE ON FUNCTION public.get_informediario_ttai(date, date) TO anon, authenticated;
