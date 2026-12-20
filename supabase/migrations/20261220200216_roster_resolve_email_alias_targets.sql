-- Let the roster editor target an existing alias email and resolve it to that
-- alias's explicit canonical Podio name. No name-similarity matching is used.
CREATE OR REPLACE FUNCTION public.roster_upsert_minute_alias(
  p_minute_email text,
  p_podio_agent text,
  p_note text DEFAULT NULL,
  p_empresa text DEFAULT NULL,
  p_telefono text DEFAULT NULL
)
RETURNS TABLE (minute_email text, podio_agent text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_email text := lower(btrim(coalesce(p_minute_email, '')));
  v_requested_agent text := btrim(coalesce(p_podio_agent, ''));
  v_agent text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.recruiters r
    WHERE r.id = auth.uid() AND lower(coalesce(r.role, '')) = 'admin'
  ) THEN
    RAISE EXCEPTION 'Solo un administrador puede editar los vínculos del roster.'
      USING ERRCODE = '42501';
  END IF;
  IF v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\\\\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Correo Minute inválido.' USING ERRCODE = '22023';
  END IF;
  IF v_requested_agent ~ '^[^[:space:]@]+@[^[:space:]@]+\\\\.[^[:space:]@]+$' THEN
    SELECT NULLIF(btrim(a.podio_agent), '')
    INTO v_agent
    FROM public.eod_agent_aliases a
    WHERE lower(btrim(a.minute_email)) = lower(v_requested_agent)
      AND lower(btrim(a.minute_email)) <> v_email
    LIMIT 1;
    IF v_agent IS NULL THEN
      RAISE EXCEPTION 'El correo de destino no tiene un vínculo canónico. Selecciona el nombre exacto del agente o un correo ya vinculado.'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    v_agent := v_requested_agent;
  END IF;
  IF v_agent = '' THEN
    RAISE EXCEPTION 'Selecciona el nombre canónico de Podio.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note, empresa, telefono)
  VALUES (v_email, v_agent, NULLIF(btrim(p_note), ''), NULLIF(btrim(p_empresa), ''), NULLIF(btrim(p_telefono), ''))
  ON CONFLICT ON CONSTRAINT eod_agent_aliases_pkey DO UPDATE SET
    podio_agent = EXCLUDED.podio_agent,
    note = coalesce(EXCLUDED.note, public.eod_agent_aliases.note),
    empresa = coalesce(EXCLUDED.empresa, public.eod_agent_aliases.empresa),
    telefono = coalesce(EXCLUDED.telefono, public.eod_agent_aliases.telefono);

  RETURN QUERY SELECT v_email, v_agent;
END;
$fn$;
