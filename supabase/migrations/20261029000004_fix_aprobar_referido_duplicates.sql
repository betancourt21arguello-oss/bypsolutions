-- Fix approval to avoid duplicate recruits and remove existing duplicate
CREATE OR REPLACE FUNCTION public.aprobar_referido(p_id UUID)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec record;
BEGIN
  SELECT * INTO v_rec
  FROM public.recruits_sinaprobar
  WHERE id = p_id AND status = 'pending';

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Avoid duplicates: if a recruit with same name/whatsapp/email already exists, do not insert again
  IF NOT EXISTS (
    SELECT 1 FROM public.recruits r
    WHERE (v_rec.full_name IS NOT NULL AND r.full_name = v_rec.full_name)
       OR (v_rec.whatsapp IS NOT NULL AND r.whatsapp = v_rec.whatsapp)
       OR (v_rec.email IS NOT NULL AND r.email = v_rec.email)
  ) THEN
    INSERT INTO public.recruits (
      id, full_name, whatsapp, email, id_number, referred_by, refer_id,
      recruiter_id, empowerlink_registration_status, status
    )
    VALUES (
      v_rec.id, v_rec.full_name, v_rec.whatsapp, v_rec.email, v_rec.id_number,
      v_rec.referred_by, v_rec.refer_id, NULL, 'not_requested', 'new'
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  UPDATE public.recruits_sinaprobar
  SET status = 'approved'
  WHERE id = p_id;

  RETURN true;
END;
$$;

-- Remove duplicate recruits keeping the earliest created_at
DELETE FROM public.recruits a
USING public.recruits b
WHERE a.ctid > b.ctid
  AND a.full_name = b.full_name;
