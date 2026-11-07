-- ============================================================================
-- 20240101000053_pagos_supervisores.sql
-- Pago a supervisores por linea de campana, para la seccion admindata.
--
-- REGLA DE NEGOCIO (definida por el usuario 2026-09-27):
--   Se paga $0.30 por cada hora RESIDENCIAL que genera el equipo de un
--   supervisor, y $0.70 por cada hora COMERCIAL.
--
-- POR QUE HAY UNA TABLA DE LINEA Y NO SOLO UNA REGLA POR NOMBRE:
--   La plataforma (EmpowerLink) separa la linea por AGENTE, no por supervisor,
--   y solo lo expone agregado en `partner_mi_generado`
--   (horas_residencial / horas_comercial / horas_sin_linea). La tabla cruda que
--   lo trae por persona, `performance_diario.horas_ap_residencial` y
--   `horas_ap_comercial`, esta bloqueada por RLS para el rol de partner: se
--   comprobo que devolvia 0 filas incluso con la consulta mas minima.
--
--   O sea que el detalle por agente NO es accesible. La linea queda
--   configurada a mano en `agente_linea` y la RPC aplica, en este orden:
--     1) la fila explicita en agente_linea (siempre gana),
--     2) la regla del nombre ("Asesor Comercial" => comercial),
--     3) residencial.
--   Ese orden replica el comportamiento de la propia app de la plataforma,
--   que cuando no hay desglose suma todo a residencial:
--     }else if(!sinRev){ acc.apResi += Number(t.horas_aprobadas)||0; }
--
-- VALIDACION DE LA REGLA (2026-09, contra partner_mi_generado):
--   comercial  calculado 125.49h  vs  plataforma 125.49h  -> EXACTO
--   total      calculado 449.21h  vs  plataforma 449.21h  -> EXACTO
--   Los 3.83h de diferencia en residencial son los que la plataforma reporta
--   como `horas_sin_linea` (agentes sin linea asignada). Se pagan como
--   residencial, que es lo que hace la plataforma.
--
-- HORAS QUE SE PAGAN: `horas_aprobadas_dia` (aprobadas por QC), no la
--   produccion. Es el mismo criterio que usa la plataforma para sus propias
--   tarifas (`partner_mi_generado.horas_aprobadas` = 449.21h, identico a
--   nuestro verificado).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Linea por agente (configuracion)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agente_linea (
  nombre      text PRIMARY KEY,
  linea       text NOT NULL DEFAULT 'residencial'
                CHECK (linea IN ('residencial', 'comercial')),
  nota        text NULL,
  actualizado timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.agente_linea IS
  'Linea de campana por agente (residencial/comercial). Fuente: configurada a '
  'mano, porque la plataforma no expone el detalle por agente con el rol de '
  'partner. La RPC aplica esta tabla y, si no hay fila, cae a la regla del '
  'nombre y despues a residencial.';

CREATE INDEX IF NOT EXISTS idx_agente_linea_linea ON public.agente_linea (linea);

ALTER TABLE public.agente_linea ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agente_linea_read ON public.agente_linea;
CREATE POLICY agente_linea_read ON public.agente_linea
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS agente_linea_write ON public.agente_linea;
CREATE POLICY agente_linea_write ON public.agente_linea
  FOR ALL TO authenticated
  USING (public._byp_norm(current_setting('request.jwt.claims', true)::jsonb ->> 'email') = 'ventas@bypsolutions.com')
  WITH CHECK (public._byp_norm(current_setting('request.jwt.claims', true)::jsonb ->> 'email') = 'ventas@bypsolutions.com');

-- ---------------------------------------------------------------------------
-- 2) Tarifas por linea (configurables, no hardcodeadas en la RPC)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tarifa_linea (
  linea   text PRIMARY KEY,
  usd_por_hora numeric(6,4) NOT NULL,
  nota    text NULL,
  CHECK (linea IN ('residencial', 'comercial'))
);

INSERT INTO public.tarifa_linea (linea, usd_por_hora, nota) VALUES
  ('residencial', 0.30, 'Regla de negocio 2026-09-27'),
  ('comercial',   0.70, 'Regla de negocio 2026-09-27')
ON CONFLICT (linea) DO UPDATE
  SET usd_por_hora = EXCLUDED.usd_por_hora, nota = EXCLUDED.nota;


-- ---------------------------------------------------------------------------
-- 3b) Semilla: quien es COMERCIAL
--
-- Se siembran los 17 nombres aunque 16 ya entren por la regla del nombre. Es
-- deliberado: (a) la fila explicita documenta la decision en la base, (b) el
-- calculo queda auditable sin depender de un LIKE sobre el nombre, y (c) si
-- alguien se llama "Asesor Comercial 018" manana, la regla lo cubre sin que
-- haya que tocar nada, pero el historico de estos 17 queda fijo.
--
-- VALIDACION: con esta semilla el comercial da 125.49h, exactamente lo que
-- reporta partner_mi_generado. Sin Alejandro Davila daba 98.99h (faltaban sus
-- 26.50h): la regla del nombre NO lo cubre porque no es "Asesor Comercial".
-- ---------------------------------------------------------------------------
INSERT INTO public.agente_linea (nombre, linea, nota) VALUES
  ('Alejandro Davila', 'comercial', 'Empresa / comercial (confirmado por el usuario 2026-09-27)'),
  ('Asesor Comercial 001', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 002', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 003', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 004', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 005', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 006', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 007', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 008', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 009', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 010', 'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 12',  'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 13',  'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 14',  'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 15',  'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 16',  'comercial', 'Regla: nombre Asesor Comercial'),
  ('Asesor Comercial 17',  'comercial', 'Regla: nombre Asesor Comercial')
ON CONFLICT (nombre) DO UPDATE
  SET linea = EXCLUDED.linea,
      nota = EXCLUDED.nota,
      actualizado = now();

-- ---------------------------------------------------------------------------
-- 3) Resolucion de linea: tabla -> regla del nombre -> residencial
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.linea_de_agente(p_nombre text)
RETURNS text
LANGUAGE sql STABLE
SET search_path = public
AS $fn$
  SELECT COALESCE(
    (SELECT l.linea FROM public.agente_linea l
      WHERE public._byp_norm(l.nombre) = public._byp_norm(p_nombre)),
    -- Regla del nombre: "Asesor Comercial 001" y demas son linea comercial.
    -- Solo aplica si el nombre NO esta en la tabla: la tabla gana siempre.
    (CASE
       WHEN public._byp_norm(p_nombre) LIKE 'asesor comercial%'
         AND NOT EXISTS (
           SELECT 1 FROM public.agente_linea l2
            WHERE public._byp_norm(l2.nombre) = public._byp_norm(p_nombre))
       THEN 'comercial'
     END),
    -- Ultimo recurso, igual que la plataforma: todo a residencial.
    'residencial'
  )
$fn$;

-- ---------------------------------------------------------------------------
-- 4) Base: horas aprobadas por agente en el mes, con su supervisor
--    Un agente sin fila en equipo_empowerlink queda como 'Sin supervisor' para
--    que sus horas NO se pierdan: aparecen en el reporte, separadas del pago.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._base_pagos(p_mes date)
RETURNS TABLE (
  nombre     text,
  supervisor text,
  linea      text,
  horas      numeric,
  usd_por_hora numeric
)
LANGUAGE sql STABLE
SET search_path = public
AS $fn$
  WITH mes AS (
    SELECT COALESCE(p_mes,
      date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date) AS ini
  ),
  horas AS (
    SELECT d.nombre::text AS nombre,
           SUM(COALESCE(d.horas_aprobadas_dia, 0))::numeric(12,2) AS horas
      FROM public.daily_podio d
      CROSS JOIN mes m
     WHERE d.fecha >= m.ini
       AND d.fecha < (m.ini + INTERVAL '1 month')::date
     GROUP BY d.nombre
  )
  SELECT h.nombre,
         COALESCE(
           (SELECT e.supervisor FROM public.equipo_empowerlink e
             WHERE public._byp_norm(e.nombre) = public._byp_norm(h.nombre)
               AND COALESCE(e.origen, 'equipo') <> 'apply'
             LIMIT 1),
           'Sin supervisor') AS supervisor,
         public.linea_de_agente(h.nombre) AS linea,
         h.horas,
         COALESCE((SELECT t.usd_por_hora FROM public.tarifa_linea t
                    WHERE t.linea = public.linea_de_agente(h.nombre)), 0)::numeric
    FROM horas h
$fn$;

-- ---------------------------------------------------------------------------
-- 5) Pago por supervisor
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_pagos_supervisores(p_mes date DEFAULT NULL)
RETURNS TABLE (
  supervisor        text,
  personas          integer,
  horas_residencial numeric,
  horas_comercial   numeric,
  horas_total       numeric,
  pago_residencial  numeric,
  pago_comercial    numeric,
  pago_total        numeric
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT b.supervisor,
         COUNT(*)::integer AS personas,
         ROUND(SUM(b.horas) FILTER (WHERE b.linea = 'residencial'), 2) AS horas_residencial,
         ROUND(SUM(b.horas) FILTER (WHERE b.linea = 'comercial'), 2)   AS horas_comercial,
         ROUND(SUM(b.horas), 2) AS horas_total,
         ROUND(SUM(b.horas * b.usd_por_hora) FILTER (WHERE b.linea = 'residencial'), 2) AS pago_residencial,
         ROUND(SUM(b.horas * b.usd_por_hora) FILTER (WHERE b.linea = 'comercial'), 2)   AS pago_comercial,
         ROUND(SUM(b.horas * b.usd_por_hora), 2) AS pago_total
    FROM public._base_pagos(p_mes) b
   GROUP BY b.supervisor
   ORDER BY 7 DESC NULLS LAST, 1
$fn$;

-- ---------------------------------------------------------------------------
-- 6) Desglose por agente (lo que se ve al hacer click en un supervisor)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_pagos_detalle(
  p_mes        date DEFAULT NULL,
  p_supervisor text DEFAULT NULL
)
RETURNS TABLE (
  nombre     text,
  linea      text,
  horas      numeric,
  usd_por_hora numeric,
  pago       numeric
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT b.nombre, b.linea, b.horas, b.usd_por_hora,
         ROUND(b.horas * b.usd_por_hora, 2) AS pago
    FROM public._base_pagos(p_mes) b
   WHERE p_supervisor IS NULL OR b.supervisor = p_supervisor
   ORDER BY 5 DESC, 1
$fn$;

GRANT EXECUTE ON FUNCTION public.get_pagos_supervisores(date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_pagos_detalle(date, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.linea_de_agente(text) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7) Guardar la linea desde la UI
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_agente_linea(
  p_nombre text,
  p_linea  text,
  p_nota   text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF p_linea NOT IN ('residencial', 'comercial') THEN
    RAISE EXCEPTION 'linea debe ser residencial o comercial, recibio %', p_linea;
  END IF;
  INSERT INTO public.agente_linea (nombre, linea, nota, actualizado)
  VALUES (p_nombre, p_linea, p_nota, now())
  ON CONFLICT (nombre) DO UPDATE
    SET linea = EXCLUDED.linea,
        nota = EXCLUDED.nota,
        actualizado = now();
END
$fn$;

GRANT EXECUTE ON FUNCTION public.set_agente_linea(text, text, text) TO authenticated;
ALTER TABLE public.tarifa_linea ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tarifa_linea_read ON public.tarifa_linea;
CREATE POLICY tarifa_linea_read ON public.tarifa_linea
  FOR SELECT TO anon, authenticated USING (true);
