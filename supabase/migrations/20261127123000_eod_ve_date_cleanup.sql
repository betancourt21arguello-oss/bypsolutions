-- ============================================================================
-- EoD: normalizacion final de fechas al dia calendario de Venezuela
-- ----------------------------------------------------------------------------
-- Los checkouts hechos despues de las 8:01 pm (corte operativo viejo) podian
-- quedar guardados con la fecha del dia siguiente. El snapshot es diario
-- (una fila por fecha + correo), asi que primero se colapsan los duplicados
-- del mismo dia real de Venezuela (se conserva el checkout mas reciente) y
-- despues se reetiqueta cada fila con el dia calendario de su created_at.
--
-- Idempotente: en una base ya alineada no borra ni actualiza nada.
-- ============================================================================

BEGIN;

-- 1. Una sola fila por (correo, dia calendario VE): gana el checkout mas reciente.
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY lower(btrim(email_minute)),
                   (created_at AT TIME ZONE 'America/Caracas')::date
      ORDER BY created_at DESC
    ) AS rn
  FROM public.eod_minute_residencial
)
DELETE FROM public.eod_minute_residencial e
 USING ranked r
 WHERE e.id = r.id
   AND r.rn > 1;

-- 2. fecha = dia calendario de Venezuela del momento del checkout.
UPDATE public.eod_minute_residencial
   SET fecha = (created_at AT TIME ZONE 'America/Caracas')::date
 WHERE fecha <> (created_at AT TIME ZONE 'America/Caracas')::date;

COMMIT;
