-- pendientes_tier2_eliminar tenia dos versiones con el mismo parametro p_id
-- (text y uuid): la API no podia elegir (PGRST203) y el boton "Eliminar" del
-- portal fallaba siempre. La version text apuntaba a tablas que no existen.
-- Ademas, el admin puede aprobar (tier2_solicitar_aprobacion) pero no eliminar.

DROP FUNCTION IF EXISTS public.pendientes_tier2_eliminar(text);

CREATE OR REPLACE FUNCTION public.pendientes_tier2_eliminar(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_equipo uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND r.role IN ('supervisor', 'admin')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_supervisor');
  END IF;

  SELECT equipo_tier2_id INTO v_equipo
  FROM public.pendiente_aprobar_tier2
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  DELETE FROM public.pendiente_aprobar_tier2 WHERE id = p_id;
  DELETE FROM public.equipo_tier2 WHERE id = v_equipo;

  RETURN jsonb_build_object('ok', true);
END;
$$;
