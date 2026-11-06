-- Migration: add pago column to leads_empresas_ia
-- Run this SQL against your database before deploying the form.

ALTER TABLE public.leads_empresas_ia
  ADD COLUMN IF NOT EXISTS pago jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_leads_empresas_ia_pago
  ON public.leads_empresas_ia USING btree (pago);
