-- ============================================================================
-- Onboarding · el camino de Inicia llega al portal del supervisor.
--
-- Apicado en producción el 02-ene-2027 (connector Supabase -> create_migration
-- "onboarding_camino_portal"). Este archivo deja la misma migración en el repo.
--
-- Motivo: desde la migracion 20270102150000 el alta de Minute la garantiza el
-- backend (onboarding-progreso -> asegurar_cuenta al aprobar) y el enlace
-- "Firmar contrato" vive en la app del agente. El portal pasa a ser solo
-- aprobacion, y para eso necesita saber el camino: en STRIKER el supervisor ya
-- no crea la cuenta de Minute (se crea dentro del flujo de firma /vincular),
-- asi que el boton debe desaparecer de su panel.
--
-- Se re-crean las dos RPCs de lectura agregando `camino` (y en "mis leads"
-- tambien la constancia del contrato y el zero-touch, para el chip de estado).
-- Cambia la firma de retorno, por eso requiere DROP.
-- ============================================================================

DROP FUNCTION IF EXISTS public.onboarding_pool();

CREATE FUNCTION public.onboarding_pool()
RETURNS TABLE (
  id uuid,
  nombre text,
  email text,
  cedula text,
  telefono text,
  entorno text,
  camino text,
  headmount_choice text,
  headmount_codigo text,
  headmount_paid boolean,
  oficina jsonb,
  estado text,
  supervisor_id text,
  tomado_at timestamptz,
  creado_at timestamptz,
  contrato_firmado_at timestamptz,
  shipping_mode text,
  decidido_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  select l.id, l.nombre, l.email, l.cedula, l.telefono, l.entorno,
         l.camino,
         l.headmount_choice, l.headmount_codigo, l.headmount_paid, l.oficina,
         l.estado, l.supervisor_id, l.tomado_at, l.creado_at, l.contrato_firmado_at,
         l.shipping_mode, l.decidido_at
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and (
      l.headmount_choice = 'comodato'
      or (l.headmount_choice = 'comprar' and l.headmount_codigo is null)
    )
    and l.estado in ('revision', 'aprobado', 'rechazado')
  order by (l.supervisor_id is null) desc, l.creado_at desc;
$$;

DROP FUNCTION IF EXISTS public.onboarding_mis_leads();

CREATE FUNCTION public.onboarding_mis_leads()
RETURNS TABLE (
  id uuid,
  nombre text,
  email text,
  cedula text,
  telefono text,
  entorno text,
  camino text,
  headmount_choice text,
  headmount_codigo text,
  headmount_paid boolean,
  activado_at timestamptz,
  oficina jsonb,
  estado text,
  supervisor_id text,
  tomado_at timestamptz,
  creado_at timestamptz,
  shipping_mode text,
  minute_email text,
  minute_org text,
  minute_created_at timestamptz,
  tier smallint,
  equipo_activado_at timestamptz,
  contrato_firmado_at timestamptz,
  zero_touch boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  select l.id, l.nombre, l.email, l.cedula, l.telefono, l.entorno,
         l.camino,
         l.headmount_choice, l.headmount_codigo, l.headmount_paid, l.activado_at, l.oficina,
         l.estado, l.supervisor_id, l.tomado_at, l.creado_at, l.shipping_mode,
         l.minute_email, l.minute_org, l.minute_created_at, l.tier, l.equipo_activado_at,
         l.contrato_firmado_at,
         coalesce(l.activado_por, '') = 'zero-touch'
  from public.onboarding_leads l
  where public.onboarding_es_equipo(auth.uid())
    and l.estado in ('revision', 'aprobado', 'activo', 'rechazado')
    and (
      l.supervisor_id = auth.uid()::text
      or (
        l.supervisor_id is not null
        and exists (
          select 1 from public.recruiters r
          where r.id = auth.uid() and r.role in ('admin', 'super_admin', 'director', 'gerente')
        )
      )
    )
  order by l.tomado_at desc nulls last, l.creado_at desc;
$$;

-- Mismos permisos que tenian las versiones anteriores.
REVOKE ALL ON FUNCTION public.onboarding_pool() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.onboarding_mis_leads() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.onboarding_pool() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.onboarding_mis_leads() TO authenticated, service_role;
