-- ============================================================================
-- Migración: Agregar columna referrer a leads_empresas_ia
-- Descripción: Campo oculto para tracking de quién refirió a la empresa.
--              Se llena desde el query param de la URL, por ejemplo: ?r=r003
-- Tabla: leads_empresas_ia
-- Fecha: 2026-09-02
-- ============================================================================

ALTER TABLE public.leads_empresas_ia
  ADD COLUMN IF NOT EXISTS referrer TEXT;

COMMENT ON COLUMN public.leads_empresas_ia.referrer IS 'Código de quién refirió a la empresa (ej: r003). Se captura del query param ?r= de la URL.';

-- ============================================================================
-- Fin de la migración
-- ============================================================================
