-- Cuentas de Minute creadas con sufijo desde /aitrainer/create-account/.
--
-- La persona ingresa un correo que ya esta en minute_credenciales, un sufijo y
-- una organizacion; minute-account-create abre la cuenta correo+sufijo@dominio
-- con la misma clave y llama a minute_registrar_cuenta_sufijo, que en una sola
-- transaccion guarda la credencial, la vincula en eod_agent_aliases y deja el
-- caso pendiente en /portal-app/admin -> Relacionar.
--
-- Marcar un caso como relacionado es solo control del administrador: no cambia
-- la cuenta, la credencial ni el vinculo.

CREATE TABLE IF NOT EXISTS public.minute_cuentas_relacionadas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_base text NOT NULL,
  sufijo text NOT NULL,
  email_nuevo text NOT NULL UNIQUE,
  org text NOT NULL,
  org_titulo text,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'relacionado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  relacionado_at timestamptz,
  relacionado_por uuid
);

CREATE INDEX IF NOT EXISTS minute_cuentas_relacionadas_base_idx
  ON public.minute_cuentas_relacionadas (email_base);

ALTER TABLE public.minute_cuentas_relacionadas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.minute_cuentas_relacionadas FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.minute_cuentas_relacionadas TO service_role;

-- Da a la cuenta nueva el mismo podio_agent que la cuenta base.
-- Los alias "aitrainer app" no cuentan: salen del nombre visible de Minute, que
-- edita el propio usuario (ver functions/aitrainer/_shared/linkedAccounts.js).
-- Un vinculo confiable que ya tuviera la cuenta nueva se respeta.
CREATE OR REPLACE FUNCTION public._minute_vincular_sufijo(p_base text, p_nuevo text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  INSERT INTO public.eod_agent_aliases AS actual (minute_email, podio_agent, note)
  SELECT p_nuevo, base.podio_agent, 'tipo: Relacionado'
    FROM public.eod_agent_aliases base
   WHERE base.minute_email = p_base
     AND btrim(base.podio_agent) <> ''
     AND lower(btrim(coalesce(base.note, ''))) <> 'aitrainer app'
  ON CONFLICT (minute_email) DO UPDATE
    SET podio_agent = EXCLUDED.podio_agent,
        note = EXCLUDED.note
    WHERE lower(btrim(coalesce(actual.note, ''))) = 'aitrainer app';
$function$;

REVOKE ALL ON FUNCTION public._minute_vincular_sufijo(text, text) FROM PUBLIC, anon, authenticated;

-- Si la cuenta base aun no tenia nombre canonico, sus cuentas con sufijo se
-- vinculan solas cuando el administrador se lo asigne en el Roster.
CREATE OR REPLACE FUNCTION public._minute_vincular_sufijos_de_base()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  PERFORM public._minute_vincular_sufijo(c.email_base, c.email_nuevo)
     FROM public.minute_cuentas_relacionadas c
    WHERE c.email_base = NEW.minute_email;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public._minute_vincular_sufijos_de_base() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS minute_vincular_sufijos ON public.eod_agent_aliases;
CREATE TRIGGER minute_vincular_sufijos
  AFTER INSERT OR UPDATE OF podio_agent, note ON public.eod_agent_aliases
  FOR EACH ROW EXECUTE FUNCTION public._minute_vincular_sufijos_de_base();

-- Solo se llama cuando Minute ya confirmo la cuenta con la clave de la base.
CREATE OR REPLACE FUNCTION public.minute_registrar_cuenta_sufijo(
  p_base text, p_sufijo text, p_org text
)
RETURNS TABLE (email text, vinculada boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_base text := lower(btrim(coalesce(p_base, '')));
  v_sufijo text := lower(btrim(coalesce(p_sufijo, '')));
  v_nuevo text;
  v_cred public.minute_credenciales%ROWTYPE;
BEGIN
  IF v_sufijo !~ '^[a-z0-9]([a-z0-9._-]{0,28}[a-z0-9])?$' THEN
    RAISE EXCEPTION 'Sufijo inválido.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_cred FROM public.minute_credenciales m WHERE m.email_minute = v_base;
  IF NOT FOUND OR v_cred.clave_minute = '' THEN
    RAISE EXCEPTION 'El correo base no tiene credencial guardada.' USING ERRCODE = 'P0002';
  END IF;

  v_nuevo := split_part(v_base, '@', 1) || '+' || v_sufijo || '@' || split_part(v_base, '@', 2);

  INSERT INTO public.minute_credenciales AS m
    (email_minute, clave_minute, agente_nombre, origen, verificado, updated_at)
  VALUES (v_nuevo, v_cred.clave_minute, v_cred.agente_nombre, 'create-account:sufijo', true, now())
  ON CONFLICT (email_minute) DO UPDATE
    SET clave_minute = EXCLUDED.clave_minute,
        agente_nombre = coalesce(m.agente_nombre, EXCLUDED.agente_nombre),
        verificado = true,
        updated_at = now();

  INSERT INTO public.minute_cuentas_relacionadas (email_base, sufijo, email_nuevo, org, org_titulo)
  VALUES (v_base, v_sufijo, v_nuevo, p_org,
          (SELECT o.titulo FROM public."minute-orgs" o WHERE btrim(o.org) = p_org LIMIT 1))
  ON CONFLICT (email_nuevo) DO NOTHING;

  PERFORM public._minute_vincular_sufijo(v_base, v_nuevo);

  RETURN QUERY
  SELECT v_nuevo, EXISTS (
    SELECT 1
      FROM public.eod_agent_aliases b
      JOIN public.eod_agent_aliases n ON n.podio_agent = b.podio_agent
     WHERE b.minute_email = v_base AND n.minute_email = v_nuevo
       AND lower(btrim(coalesce(b.note, ''))) <> 'aitrainer app'
       AND lower(btrim(coalesce(n.note, ''))) <> 'aitrainer app'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.minute_registrar_cuenta_sufijo(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.minute_registrar_cuenta_sufijo(text, text, text) TO service_role;

-- Casos sin marcar, para el panel de administracion.
CREATE OR REPLACE FUNCTION public.get_minute_relacionar()
RETURNS TABLE (
  id uuid, email_base text, email_nuevo text, org text, org_titulo text,
  podio_agent text, created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_recruiter_admin() THEN
    RAISE EXCEPTION 'Solo un administrador puede ver las cuentas por relacionar.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT c.id, c.email_base, c.email_nuevo, c.org, c.org_titulo, a.podio_agent, c.created_at
    FROM public.minute_cuentas_relacionadas c
    LEFT JOIN public.eod_agent_aliases a
      ON a.minute_email = c.email_nuevo
     AND lower(btrim(coalesce(a.note, ''))) <> 'aitrainer app'
   WHERE c.estado = 'pendiente'
   ORDER BY c.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_minute_relacionar() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_minute_relacionar() TO authenticated;

CREATE OR REPLACE FUNCTION public.minute_marcar_relacionado(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.is_recruiter_admin() THEN
    RAISE EXCEPTION 'Solo un administrador puede marcar cuentas como relacionadas.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.minute_cuentas_relacionadas c
     SET estado = 'relacionado', relacionado_at = now(), relacionado_por = auth.uid()
   WHERE c.id = p_id AND c.estado = 'pendiente';
  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.minute_marcar_relacionado(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.minute_marcar_relacionado(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
