-- ============================================================================
-- Migración: Agregar columna pago a leads_empresas_ia
-- Descripción: Método de pago preferido por el propietario del negocio.
--              Se llena desde el paso final del quiz "Gana con IA".
--              Forma del JSONB:
--                { "method": "binance", "binanceId": "43803038" }
--                { "method": "erc20",   "wallet": "0x..." }
-- Tabla: leads_empresas_ia
-- Fecha: 2026-09-17
-- ============================================================================

ALTER TABLE public.leads_empresas_ia
  ADD COLUMN IF NOT EXISTS pago JSONB NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.leads_empresas_ia.pago IS 'Método de pago preferido por el propietario (Binance o wallet ERC20 USDT) con sus datos asociados, en JSONB.';

CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_pago
  ON public.leads_empresas_ia USING BTREE (pago);

-- ============================================================================
-- Fin de la migración
-- ============================================================================