-- ============================================================================
-- Add the columns the apply form sends when inserting a recruit.
--
-- submitForm() posts to "recruits" these fields that are not (yet) in the
-- schema:
--   * hardware_status  (VERIFIED_EXIF / VERIFIED_UA / NEEDS_MANUAL_REVIEW /
--                       REJECTED_HARDWARE / "")
--   * detected_model   (string | null)
--   * id_photo_url     (string | null)
--
-- Without them PostgREST returns 400 on INSERT
-- ("POST /rest/v1/recruits?select=id 400").
-- ============================================================================

ALTER TABLE recruits
  ADD COLUMN IF NOT EXISTS hardware_status TEXT,
  ADD COLUMN IF NOT EXISTS detected_model  TEXT,
  ADD COLUMN IF NOT EXISTS id_photo_url    TEXT;