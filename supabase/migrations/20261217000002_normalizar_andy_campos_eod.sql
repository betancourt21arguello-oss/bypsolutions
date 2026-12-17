-- ============================================================================
-- Normalizar nombre EoD de Andy Campos (antes 'Andy Meca') para que coincida
-- con podio_comercios y con la asignacion a Francisco Campos.
-- Idempotente.
-- ============================================================================

UPDATE public.eod_agent_aliases
   SET podio_agent = 'Andy Campos'
 WHERE lower(btrim(minute_email)) = 'andymecaia@proton.me'
   AND lower(btrim(coalesce(podio_agent, ''))) = 'andy meca';

DELETE FROM public.podio_comercios_asignado
 WHERE nombre_comercio = 'Andy Meca';

SELECT minute_email, podio_agent, empresa, telefono
  FROM public.eod_agent_aliases
 WHERE lower(btrim(minute_email)) = 'andymecaia@proton.me';
