-- ============================================================================
-- FIX 2026-10-25: la firma del contrato de comodato en /aitrainer/apply/
-- fallaba con:  column "empowerlink_consent_accepted" of relation
--               "recruits" does not exist
--
-- Motivo: update_recruit_personal_data (00069) asigna la columna
-- empowerlink_consent_accepted, que nunca existio en public.recruits.
-- La 00044 anadio empowerlink_consent_at / _version / _commitment_accepted
-- pero no _consent_accepted, y en Postgres un plpgsql con SET search_path=''
-- resuelve las columnas al planificar (en runtime), por lo que el RPC quedo
-- roto sin que la migracion de error al aplicarse.
--
-- El flujo afectado era el del reclutador (?reclutador=...): create_recruit_initial
-- + update_recruit_personal_data en el paso 6 del apply.
-- Idempotente.
-- ============================================================================

ALTER TABLE public.recruits
  ADD COLUMN IF NOT EXISTS empowerlink_consent_accepted BOOLEAN NOT NULL DEFAULT false;
