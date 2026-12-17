-- ============================================================================
-- Migration: asignar Juan Carlos Rodriguez Marrero y Juan Carlos Prado Music
--            a Francisco Eloy Campos Medrano + alta EoD de Marrero
-- ----------------------------------------------------------------------------
-- Contexto: empresas activas reportadas por operaciones (dic-2026):
--   +58Cars (Jesus Rodriguez Rodriguez, Jesus Rodriguez), MecaGarage
--   (Armando Jose Ferrer Gonzalez, Kevin Rodriguez, Andy Campos;
--    supervisor Francisco Campos, 2 celulares MECA-1/MECA-2), Empresas Polar
--   (Jose Gregorio Pino Pimentel, Juan Carlos Rodriguez Marrero),
--   Inversiones Telotengo CA (Alvaro Sepulveda), Buen clima Caracas
--   (Juan Carlos Prado Music).
--
-- Faltaba:
--   1. Juan Carlos Rodriguez Marrero (juanromarrero@gmail.com) no tenia fila
--      en podio_comercios_asignado ni en eod_agent_aliases -> no aparecia en
--      /aitrainer/empresas ni en el seguimiento EoD.
--   2. Juan Carlos Prado Music ya estaba asignado a Francisco (migracion
--      20261127160000); se reafirma por idempotencia.
--
-- telefono de Marrero queda NULL (telefono propio) hasta que operaciones
-- indique si comparte Polar-1 con Jose Gregorio Pino Pimentel.
--
-- Idempotente.
-- ============================================================================

INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id, supervisor_nombre)
VALUES
  ('Juan Carlos Rodriguez Marrero', '83723f7d-4195-4f3a-9cae-775a512b9be6'::uuid, 'Francisco Eloy Campos Medrano'),
  ('Juan Carlos Prado Music',       '83723f7d-4195-4f3a-9cae-775a512b9be6'::uuid, 'Francisco Eloy Campos Medrano')
ON CONFLICT (nombre_comercio) DO UPDATE
SET supervisor_id     = EXCLUDED.supervisor_id,
    supervisor_nombre = EXCLUDED.supervisor_nombre;

INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note, empresa, telefono)
VALUES
  ('juanromarrero@gmail.com', 'Juan Carlos Rodriguez Marrero', 'empresa-comodato', 'Empresas Polar', NULL)
ON CONFLICT (minute_email) DO UPDATE
SET podio_agent = EXCLUDED.podio_agent,
    note        = EXCLUDED.note,
    empresa     = EXCLUDED.empresa;

-- Verificacion
SELECT nombre_comercio, supervisor_nombre
  FROM public.podio_comercios_asignado
 WHERE nombre_comercio IN ('Juan Carlos Rodriguez Marrero', 'Juan Carlos Prado Music');

SELECT minute_email, podio_agent, empresa, note, telefono
  FROM public.eod_agent_aliases
 WHERE minute_email = 'juanromarrero@gmail.com';
