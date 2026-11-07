-- ============================================================================
-- Migration: create equipo_empowerlink table
--
-- Root cause:
--   This table was created manually in the Supabase Dashboard and had no
--   versioned migration. It is the central data source for the portal-app
--   dashboard (referidos, ranking, equipo views).
--
-- Columns inferred from existing RPCs and migrations:
--   nombre            text   -- member display name
--   horas_aprobadas   text   -- approved hours (stored as text, parsed in RPCs)
--   no_aprobadas      text   -- rejected hours
--   supervisor        text   -- supervisor name or id-as-text
--   flag              text   -- arbitrary flag
--   suppervisot_id    uuid   -- supervisor uuid (note: typo preserved for
--                             compatibility with existing RPCs)
--   created_at        timestamptz
--   updated_at        timestamptz
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.equipo_empowerlink (
  nombre            text,
  horas_aprobadas   text,
  no_aprobadas      text,
  supervisor        text,
  flag              text,
  suppervisot_id    uuid,
  created_at        timestamptz DEFAULT now(),
  updated_at        timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_suppervisot_id
  ON public.equipo_empowerlink(suppervisot_id);

CREATE INDEX IF NOT EXISTS idx_equipo_empowerlink_created_at
  ON public.equipo_empowerlink(created_at);

-- Trigger: sync suppervisot_id from supervisor text (if it casts to uuid)
CREATE OR REPLACE FUNCTION public.trg_sync_equipo_empowerlink_suppervisot_id()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  BEGIN
    NEW.suppervisot_id := NEW.supervisor::uuid;
  EXCEPTION
    WHEN OTHERS THEN
      NEW.suppervisot_id := NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_equipo_empowerlink_suppervisot_id
  ON public.equipo_empowerlink;

CREATE TRIGGER trg_sync_equipo_empowerlink_suppervisot_id
  BEFORE INSERT OR UPDATE OF supervisor ON public.equipo_empowerlink
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sync_equipo_empowerlink_suppervisot_id();

-- Trigger: updated_at
CREATE OR REPLACE FUNCTION public.update_equipo_empowerlink_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS equipo_empowerlink_updated_at
  ON public.equipo_empowerlink;

CREATE TRIGGER equipo_empowerlink_updated_at
  BEFORE UPDATE ON public.equipo_empowerlink
  FOR EACH ROW
  EXECUTE FUNCTION public.update_equipo_empowerlink_updated_at();

-- RLS (safety net; existing SECURITY DEFINER RPCs already bypass this)
ALTER TABLE IF EXISTS public.equipo_empowerlink ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "supervisor_read_own_team" ON public.equipo_empowerlink;
CREATE POLICY "supervisor_read_own_team"
  ON public.equipo_empowerlink
  FOR SELECT TO authenticated
  USING (suppervisot_id::text = auth.uid()::text);
