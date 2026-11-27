-- ============================================================================
-- Fix: Empresas telefonos y grupos (Alvaro Sepulveda, Kevin Rodriguez, MECA GARAGE)
-- ----------------------------------------------------------------------------
-- Correcciones solicitadas:
-- 1. Alvaro Sepulveda -> solo, 1 telefono (peroljack@gmail.com NO debe compartir MECA-1)
-- 2. Kevin Rodriguez -> agrupado con Armando Jose Ferrer González (ya OK en MECA-2)
-- 3. MECA GARAGE -> 3 cuentas, asignar telefono a Andy Meca (andymecaia@proton.me)
-- ============================================================================

BEGIN;

-- 1. Quitar peroljack@gmail.com de MECA-1 (Alvaro Sepulveda es solo)
--    Asignar telefono propio (NULL = telefono propio, 1 cuenta = 1 telefono)
UPDATE public.eod_agent_aliases
SET telefono = NULL
WHERE lower(btrim(minute_email)) = 'peroljack@gmail.com';

-- 2. Asignar telefono a Andy Meca (MECA GARAGE - 3ra cuenta)
--    Usar MECA-3 para el tercer telefono de MECA GARAGE
UPDATE public.eod_agent_aliases
SET telefono = 'MECA-3'
WHERE lower(btrim(minute_email)) = 'andymecaia@proton.me';

-- 3. Verificar que Kevin Rodriguez y Armando Jose Ferrer González comparten MECA-2
--    (ya deberian estar correctos, pero validamos)
-- kevinmecaia@proton.me -> MECA-2
-- ajferrer1993@gmail.com -> MECA-2

-- 4. Verificacion final
SELECT minute_email, podio_agent, empresa, telefono, note
FROM public.eod_agent_aliases
WHERE lower(btrim(minute_email)) IN (
  'alvaro.sepulveda@empowerlinkbpo.net',
  'peroljack@gmail.com',
  'kevinmecaia@proton.com',
  'kevin.rodriguez@empowerlinkbpo.net',
  'kevinmecaia@proton.me',
  'armando.jose@empowerlinkbpo.net',
  'ajferrer1993@gmail.com',
  'andymecaia@proton.me'
)
ORDER BY podio_agent, minute_email;

COMMIT;