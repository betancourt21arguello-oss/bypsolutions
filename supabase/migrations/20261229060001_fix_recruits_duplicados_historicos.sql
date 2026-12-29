-- ============================================================================
-- Reparación genérica de duplicados históricos del mismo bug:
--   equipo_empowerlink apuntaba a un recruit fantasma (origen='equipo',
--   phone_model='n/a', sin datos de contacto) y luego la persona aplicó y se
--   creó su recruit real (origen='apply') sin fila de equipo.
--
-- Por cada par inequívoco (un solo fantasma, una sola fila de equipo, sin
-- contratos/decisiones/agentes/formulario ni envíos asociados al fantasma):
--   - la fila de equipo se enlaza al recruit real y pasa a origen='apply'
--     (conservando supervisor, fuente, binance y lock);
--   - se elimina el recruit fantasma.
--
-- Idempotente: si ya no quedan pares, no hace nada.
-- ============================================================================

DO $fix$
DECLARE
  v_pair record;
BEGIN
  FOR v_pair IN
    SELECT a.id   AS apply_id,
           e.id   AS phantom_id,
           eq.nombre AS equipo_nombre
      FROM public.recruits a
      JOIN public.recruits e
        ON e.id <> a.id
       AND e.origen = 'equipo'
       AND COALESCE(e.phone_model, '') = 'n/a'
       AND COALESCE(e.email, '') = ''
       AND COALESCE(e.whatsapp, '') = ''
       AND COALESCE(e.id_number, '') = ''
       AND public._byp_pago_norm(e.full_name) = public._byp_pago_norm(a.full_name)
      JOIN public.equipo_empowerlink eq
        ON eq.id = e.id
       AND eq.recruit_id IS NULL
       AND public._byp_pago_norm(eq.nombre) = public._byp_pago_norm(a.full_name)
     WHERE a.origen = 'apply'
       AND a.full_name IS NOT NULL
       AND public._byp_pago_norm(a.full_name) <> ''
       -- El recruit real todavía no tiene fila de equipo.
       AND NOT EXISTS (
             SELECT 1 FROM public.equipo_empowerlink x
              WHERE x.id = a.id OR x.recruit_id = a.id
           )
       -- El fantasma tiene exactamente una fila de equipo (evita homónimos
       -- duplicados como el caso de dos filas compartiendo id).
       AND (
             SELECT count(*) FROM public.equipo_empowerlink x
              WHERE x.id = e.id
           ) = 1
       -- El fantasma no tiene dependencias que se perderían al borrarlo.
       AND NOT EXISTS (SELECT 1 FROM public.agents x WHERE x.recruit_id = e.id)
       AND NOT EXISTS (SELECT 1 FROM public.headmount_envios x WHERE x.recruit_id = e.id)
       AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_contracts x WHERE x.recruit_id = e.id)
       AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_decision x WHERE x.recruit_id = e.id)
       AND NOT EXISTS (SELECT 1 FROM public."formulario-aitrainer" x WHERE x.recruit_id = e.id)
     ORDER BY a.created_at DESC
  LOOP
    UPDATE public.equipo_empowerlink
       SET id = v_pair.apply_id,
           origen = 'apply',
           updated_at = now()
     WHERE nombre = v_pair.equipo_nombre
       AND id = v_pair.phantom_id;

    DELETE FROM public.recruits r
     WHERE r.id = v_pair.phantom_id
       AND r.origen = 'equipo'
       AND NOT EXISTS (
             SELECT 1 FROM public.equipo_empowerlink x
              WHERE x.id = r.id OR x.recruit_id = r.id
           )
       AND NOT EXISTS (SELECT 1 FROM public.agents x WHERE x.recruit_id = r.id)
       AND NOT EXISTS (SELECT 1 FROM public.headmount_envios x WHERE x.recruit_id = r.id)
       AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_contracts x WHERE x.recruit_id = r.id)
       AND NOT EXISTS (SELECT 1 FROM public.recruit_headmount_decision x WHERE x.recruit_id = r.id)
       AND NOT EXISTS (SELECT 1 FROM public."formulario-aitrainer" x WHERE x.recruit_id = r.id);
  END LOOP;
END;
$fix$;
