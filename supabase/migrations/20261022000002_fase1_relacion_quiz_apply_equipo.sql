-- ============================================================================
-- Migration: Fase 1 — Relacionar datos quiz → apply → equipo_empowerlink
--
-- Objetivo: unir en una sola consulta los datos de:
--   - public."formulario-aitrainer"  (quiz, lead)   -> recruit_id
--   - public.recruits                 (apply/postulación) -> tabla pivote
--   - public.equipo_empowerlink       (scraper, horas)   -> recruit_id + email
--
-- Columnas nuevas:
--   equipo_empowerlink.recruit_id  uuid  FK -> public.recruits.id
--   equipo_empowerlink.email        text
--   "formulario-aitrainer".recruit_id uuid  FK -> public.recruits.id
--
-- RPCs (SECURITY DEFINER, ejecutables por anon y authenticated):
--   link_empowerlink_to_recruit(p_empowerlink_row_id uuid, p_recruit_id uuid)
--   link_quiz_to_recruit(p_quiz_id uuid, p_recruit_id uuid)
--
-- Idempotente: ADD COLUMN IF NOT EXISTS + CREATE OR REPLACE + GRANT.
-- ============================================================================

-- 1) equipo_empowerlink: columnas nuevas + FK + índices
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS recruit_id uuid REFERENCES public.recruits(id),
  ADD COLUMN IF NOT EXISTS email text;

CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_recruit_id
  ON public.equipo_empowerlink(recruit_id);

CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_email
  ON public.equipo_empowerlink(email);

COMMENT ON COLUMN public.equipo_empowerlink.recruit_id IS
  'Vincula la fila del scraper con public.recruits.id (Fase 1).';
COMMENT ON COLUMN public.equipo_empowerlink.email IS
  'Match directo por email si el FK (recruit_id) aún no se puede poblar.';

-- 2) "formulario-aitrainer": columna nueva + FK + índice
ALTER TABLE public."formulario-aitrainer"
  ADD COLUMN IF NOT EXISTS recruit_id uuid REFERENCES public.recruits(id);

CREATE INDEX IF NOT EXISTS idx_formulario_aitrainer_recruit_id
  ON public."formulario-aitrainer"(recruit_id);

COMMENT ON COLUMN public."formulario-aitrainer".recruit_id IS
  'Vincula la fila del quiz con public.recruits.id (Fase 1).';

-- ----------------------------------------------------------------------------
-- 3) RPC link_empowerlink_to_recruit
--    Vincula una fila del scraper (equipo_empowerlink) con un recruit.
--    Setea recruit_id (FK directa) y email (respaldo para el JOIN por email).
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.link_empowerlink_to_recruit(uuid, uuid);
CREATE FUNCTION public.link_empowerlink_to_recruit(
  p_empowerlink_row_id uuid,
  p_recruit_id         uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_recruit_email text;
  v_found       boolean;
BEGIN
  -- Validar que el recruit exista (respeta la FK).
  SELECT r.email INTO v_recruit_email
  FROM public.recruits r
  WHERE r.id = p_recruit_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok',      false,
      'reason',  'recruit_not_found',
      'recruit_id', p_recruit_id
    );
  END IF;

  -- Vincular la fila del scraper: FK directa + email como respaldo.
  UPDATE public.equipo_empowerlink e
     SET recruit_id = p_recruit_id,
         email      = v_recruit_email
   WHERE e.id = p_empowerlink_row_id;

  GET DIAGNOSTICS v_found = ROW_COUNT;

  IF NOT v_found THEN
    RETURN jsonb_build_object(
      'ok',      false,
      'reason',  'empowerlink_row_not_found',
      'row_id',  p_empowerlink_row_id
    );
  END IF;

  RETURN jsonb_build_object(
    'ok',        true,
    'recruit_id', p_recruit_id,
    'email',      v_recruit_email
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.link_empowerlink_to_recruit(uuid, uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4) RPC link_quiz_to_recruit
--    Vincula una fila del quiz ("formulario-aitrainer") con un recruit.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.link_quiz_to_recruit(uuid, uuid);
CREATE FUNCTION public.link_quiz_to_recruit(
  p_quiz_id   uuid,
  p_recruit_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_found boolean;
BEGIN
  -- Validar que el recruit exista (respeta la FK).
  PERFORM 1 FROM public.recruits r WHERE r.id = p_recruit_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok',      false,
      'reason',  'recruit_not_found',
      'recruit_id', p_recruit_id
    );
  END IF;

  UPDATE public."formulario-aitrainer" f
     SET recruit_id = p_recruit_id
   WHERE f.id = p_quiz_id;

  GET DIAGNOSTICS v_found = ROW_COUNT;

  IF NOT v_found THEN
    RETURN jsonb_build_object(
      'ok',     false,
      'reason', 'quiz_row_not_found',
      'quiz_id', p_quiz_id
    );
  END IF;

  RETURN jsonb_build_object(
    'ok',        true,
    'recruit_id', p_recruit_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.link_quiz_to_recruit(uuid, uuid) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5) Backfill equipo_empowerlink: vincular filas existentes por nombre.
--    El scraper no extrae email, así que el match es contra recruits.full_name.
--    email queda NULL hasta que alguien lo rellene (o se ejecute el RPC).
--    Idempotente: solo toca filas con recruit_id IS NULL.
-- ----------------------------------------------------------------------------
UPDATE public.equipo_empowerlink e
SET recruit_id = sub.r_id
FROM (
  SELECT DISTINCT ON (e2.participante_id) e2.participante_id AS e_id, r.id AS r_id
  FROM public.equipo_empowerlink e2
  JOIN public.recruits r
    ON lower(btrim(e2.nombre)) = lower(btrim(r.full_name))
   AND e2.nombre IS NOT NULL
   AND btrim(e2.nombre) <> ''
   AND e2.recruit_id IS NULL
  ORDER BY e2.participante_id, r.created_at DESC
) sub
WHERE e.participante_id = sub.e_id;

-- ----------------------------------------------------------------------------
-- 6) Backfill "formulario-aitrainer": vincular filas existentes por email
--    o cédula contra public.recruits.
--    Idempotente: solo toca filas con recruit_id IS NULL.
-- ----------------------------------------------------------------------------
UPDATE public."formulario-aitrainer" f
SET recruit_id = sub.r_id
FROM (
  SELECT DISTINCT ON (f2.id) f2.id AS f_id, r.id AS r_id
  FROM public."formulario-aitrainer" f2
  JOIN public.recruits r
    ON (
          (lower(btrim(f2.email)) = lower(btrim(r.email))
           AND f2.email IS NOT NULL AND btrim(f2.email) <> '')
       OR (f2.id_number = r.id_number
           AND f2.id_number IS NOT NULL AND btrim(f2.id_number) <> '')
      )
   AND f2.recruit_id IS NULL
  ORDER BY f2.id, r.created_at DESC
) sub
WHERE f.id = sub.f_id;

-- ----------------------------------------------------------------------------
-- 7) Verificación: consulta unificada (plan, paso 6).
--    Ejecutar con un correo de prueba para validar el JOIN de 3 fuentes.
-- ----------------------------------------------------------------------------
-- SELECT
--   r.id AS recruit_id,
--   r.full_name,
--   r.email,
--   r.id_number,
--   r.empowerlink_account_created_at,
--   e.horas_aprobadas,
--   e.suppervisot_id AS supervisor_id,
--   f.horas_mes AS quiz_horas_mes,
--   f.salario_estimado AS quiz_salario,
--   f.origen
-- FROM public.recruits r
-- LEFT JOIN public.equipo_empowerlink e ON e.recruit_id = r.id OR e.email = r.email
-- LEFT JOIN public."formulario-aitrainer" f ON f.recruit_id = r.id
-- WHERE r.email = '<correo>';

RESET search_path;
