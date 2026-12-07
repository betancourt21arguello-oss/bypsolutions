-- ============================================================================
-- Migration: ajuste manual en DOLARES para el podio (diciembre 2026)
--
-- Agrega la columna public.ajustes_manuales.ajuste_manual_dolares para guardar
-- ajustes expresados en dinero (no en horas), y actualiza la RPC
-- get_podio_ajustes_manuales para devolverla.
--
-- Diseno:
--   * ajuste_manual_monto sigue en HORAS (ajustes legacy).
--   * ajuste_manual_dolares es en DINERO (USD). Cuando es > 0, el frontend lo
--     suma directo al pago del mes (no lo convierte a horas).
--   * Filtro por mes calendario actual (zona Caracas): la RPC devuelve solo
--     ajustes cuya fecha cae en el mes actual.
--   * Vinculacion por nombre (cruza con equipo_empowerlink.nombre via
--     normalizarNombre).
-- ============================================================================

-- 1) Nueva columna: monto del ajuste en dolares
ALTER TABLE public.ajustes_manuales
  ADD COLUMN IF NOT EXISTS ajuste_manual_dolares numeric(10,2) NOT NULL DEFAULT 0;

-- 2) RPC de lectura: devuelve tambien ajuste_manual_dolares
DROP FUNCTION IF EXISTS public.get_podio_ajustes_manuales(text);
CREATE OR REPLACE FUNCTION public.get_podio_ajustes_manuales(
  p_nombre text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  nombre text,
  ajuste_manual_monto numeric,
  ajuste_manual_dolares numeric,
  ajuste_manual_concepto text,
  ajuste_manual_fecha date,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, nombre, ajuste_manual_monto, ajuste_manual_dolares,
         ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at
  FROM public.ajustes_manuales
  WHERE (p_nombre IS NULL OR nombre = p_nombre)
    AND ajuste_manual_fecha >= date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp)::date
    AND ajuste_manual_fecha <  (date_trunc('month', (now() AT TIME ZONE 'America/Caracas')::timestamp) + interval '1 month')::date
  ORDER BY ajuste_manual_fecha DESC, created_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_podio_ajustes_manuales(text) TO anon, authenticated;

-- 3) Ajustes manuales de Diciembre 2026 (Rollover de Noviembre) en DOLARES.
--    Idempotente: actualiza la fila del mes si ya existe, si no la inserta.
--    ajuste_manual_monto = 0 (no se suman horas); el dinero va en
--    ajuste_manual_dolares y se paga tal cual.

DO $$
DECLARE
  v_id uuid;
  v_concepto text := 'Rollover de Noviembre';
  v_fecha date := DATE '2026-12-07';
BEGIN
  -- Gabriela Valentina Salazar Rojas — $7.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Gabriela Valentina Salazar Rojas'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Gabriela Valentina Salazar Rojas', 0, 7.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 7.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Kristal Zuyuet Mock Dirinot — $3.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Kristal Zuyuet Mock Dirinot'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Kristal Zuyuet Mock Dirinot', 0, 3.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Claret Dubraska Lima Velasquez — $2.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Claret Dubraska Lima Velasquez'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Claret Dubraska Lima Velasquez', 0, 2.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 2.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Carly Planchez — $6.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Carly Planchez'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Carly Planchez', 0, 6.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 6.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Maria Davila — $3.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Maria Davila'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Maria Davila', 0, 3.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Valeria Nathaly Munoz Requena — $4.00
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Valeria Nathaly Munoz Requena'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Valeria Nathaly Munoz Requena', 0, 4.00, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 4.00, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Dugleny Valentina Verenzuela Navas — $9.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Dugleny Valentina Verenzuela Navas'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Dugleny Valentina Verenzuela Navas', 0, 9.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 9.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Maria Victoria Chirinos Rivas — $0.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Maria Victoria Chirinos Rivas'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Maria Victoria Chirinos Rivas', 0, 0.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 0.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Daiyelin Coromoto Mendoza Ovalles — $5.00
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Daiyelin Coromoto Mendoza Ovalles'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Daiyelin Coromoto Mendoza Ovalles', 0, 5.00, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 5.00, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Michelle Carolina Hurtado Flores — $3.00
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Michelle Carolina Hurtado Flores'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Michelle Carolina Hurtado Flores', 0, 3.00, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.00, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Ronny Jose Bravo Ramos — $0.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Ronny Jose Bravo Ramos'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Ronny Jose Bravo Ramos', 0, 0.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 0.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Zuleika Josefina Paez Caruto — $3.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Zuleika Josefina Paez Caruto'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Zuleika Josefina Paez Caruto', 0, 3.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Mariangel Urbaes — $0.60
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Mariangel Urbaes'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Mariangel Urbaes', 0, 0.60, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 0.60, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Katheryn Sabrina Linares Camargo — $0.20
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Katheryn Sabrina Linares Camargo'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Katheryn Sabrina Linares Camargo', 0, 0.20, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 0.20, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Cinthya Gianyna Medina Velez — $1.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Cinthya Gianyna Medina Velez'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Cinthya Gianyna Medina Velez', 0, 1.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 1.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Antonio Manuel Rojas — $2.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Antonio Manuel Rojas'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Antonio Manuel Rojas', 0, 2.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 2.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Luis Escobar — $3.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Luis Escobar'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Luis Escobar', 0, 3.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Gabriela Alejandra Zambrano Pernia — $3.20
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Gabriela Alejandra Zambrano Pernia'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Gabriela Alejandra Zambrano Pernia', 0, 3.20, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.20, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Alejandra Valentina Rojas Cumana — $4.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Alejandra Valentina Rojas Cumana'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Alejandra Valentina Rojas Cumana', 0, 4.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 4.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Luis Felipe — $4.50
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Luis Felipe'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Luis Felipe', 0, 4.50, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 4.50, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Yamel Rovaina — $8.35
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Yamel Rovaina'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Yamel Rovaina', 0, 8.35, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 8.35, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Ninoska Leisy Carolina Duran Maldonado — $7.28
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Ninoska Leisy Carolina Duran Maldonado'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Ninoska Leisy Carolina Duran Maldonado', 0, 7.28, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 7.28, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Maria Gabriela Perdomo Rivas — $7.00
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Maria Gabriela Perdomo Rivas'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Maria Gabriela Perdomo Rivas', 0, 7.00, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 7.00, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Eddy Josefina Soto Torres — $5.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Eddy Josefina Soto Torres'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Eddy Josefina Soto Torres', 0, 5.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 5.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Santiago Diaz — $4.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Santiago Diaz'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Santiago Diaz', 0, 4.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 4.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Dayerling Nazareth Morales Nunez — $3.40
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Dayerling Nazareth Morales Nunez'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Dayerling Nazareth Morales Nunez', 0, 3.40, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 3.40, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Miranda Maria Camacho Ochoa — $1.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Miranda Maria Camacho Ochoa'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Miranda Maria Camacho Ochoa', 0, 1.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 1.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Roger Alejandro Aldana — $1.80
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Roger Alejandro Aldana'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Roger Alejandro Aldana', 0, 1.80, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 1.80, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;

  -- Luis Calvetti Moreno — $1.60
  SELECT id INTO v_id FROM public.ajustes_manuales
   WHERE nombre = 'Luis Calvetti Moreno'
     AND ajuste_manual_fecha >= DATE '2026-12-01'
     AND ajuste_manual_fecha <  DATE '2027-01-01'
   ORDER BY ajuste_manual_fecha DESC, created_at DESC LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.ajustes_manuales (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha, created_at, updated_at)
    VALUES ('Luis Calvetti Moreno', 0, 1.60, v_concepto, v_fecha, now(), now());
  ELSE
    UPDATE public.ajustes_manuales SET ajuste_manual_monto = 0, ajuste_manual_dolares = 1.60, ajuste_manual_concepto = v_concepto, ajuste_manual_fecha = v_fecha, updated_at = now() WHERE id = v_id;
  END IF;
END;
$$;
