-- ============================================================
-- 20240101000032_get_apply_url.sql
-- Link de referido (?reclutador=<alias>&referido=<uuid>) calculado
-- EN RUNTIME para la app podio, para que los links aparezcan
-- automaticamente en cuanto alguien nuevo se registre en recruits
-- (sin rebuild ni redeploy).
-- ============================================================

CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE OR REPLACE FUNCTION public._byp_norm(s text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $functionBody$
  SELECT trim(regexp_replace(lower(COALESCE(s, '')), '\s+', ' ', 'g'))
$functionBody$;

CREATE OR REPLACE FUNCTION public.get_apply_url(p_member_name text)
RETURNS TABLE (apply_url text, referido_id uuid, reclutador_alias text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $functionBody$
DECLARE
  v_eq         text[];
  v_eqlast     text;
  r            record;
  v_rt         text[];
  j            int;
  pos          int;
  ok           boolean;
  found        boolean;
  t            text;
  v_minlen     int;
  v_cnt        int  := 0;
  v_exact      uuid := NULL;
  v_first_cand uuid := NULL;
  v_fb         uuid := NULL;
  v_pick       uuid := NULL;
  v_alias      text;
BEGIN
  IF p_member_name IS NULL OR btrim(p_member_name) = '' THEN RETURN; END IF;

SELECT string_to_array(public._byp_norm(e.nombre), ' ') INTO v_eq
  FROM public.equipo_empowerlink e
 WHERE public._byp_norm(e.nombre) = public._byp_norm(p_member_name)
   AND COALESCE(e.origen, 'equipo') <> 'apply'
 LIMIT 1;
  IF v_eq IS NULL OR array_length(v_eq, 1) IS NULL THEN RETURN; END IF;
  v_eqlast := v_eq[array_length(v_eq, 1)];

SELECT COALESCE(rc.alias, 'daniela') INTO v_alias
  FROM public.equipo_empowerlink e
  LEFT JOIN public.recruiters rc ON rc.id = e.suppervisot_id
 WHERE public._byp_norm(e.nombre) = public._byp_norm(p_member_name)
   AND COALESCE(e.origen, 'equipo') <> 'apply'
 LIMIT 1;

  -- Pase 1: subconjunto ordenado (matcher principal)
  FOR r IN SELECT id, full_name FROM public.recruits ORDER BY full_name, id
  LOOP
    v_rt := string_to_array(public._byp_norm(r.full_name), ' ');
    IF v_rt IS NULL OR array_length(v_rt, 1) IS NULL THEN CONTINUE; END IF;
    IF array_length(v_rt, 1) < 2 OR array_length(v_rt, 1) > array_length(v_eq, 1) THEN CONTINUE; END IF;

    ok := true; pos := 1;
    FOR j IN 1..array_length(v_rt, 1) LOOP
      t := v_rt[j];
      found := false;
      IF j = 1 THEN
        WHILE pos <= array_length(v_eq, 1) LOOP
          EXIT WHEN v_eq[pos] = t;
          IF pos = 1 THEN
            v_minlen := LEAST(length(v_eq[1]), length(t));
            EXIT WHEN v_minlen >= 4 AND substring(v_eq[1] FROM 1 FOR v_minlen) = substring(t FROM 1 FOR v_minlen);
          END IF;
          pos := pos + 1;
        END LOOP;
        IF pos <= array_length(v_eq, 1) THEN found := true; pos := pos + 1; END IF;
      ELSE
        WHILE pos <= array_length(v_eq, 1) LOOP
          EXIT WHEN v_eq[pos] = t;
          pos := pos + 1;
        END LOOP;
        IF pos <= array_length(v_eq, 1) THEN found := true; pos := pos + 1; END IF;
      END IF;
      IF NOT found THEN ok := false; EXIT; END IF;
    END LOOP;

    IF ok THEN
      v_cnt := v_cnt + 1;
      IF v_first_cand IS NULL THEN v_first_cand := r.id; END IF;
      IF v_exact IS NULL AND public._byp_norm(r.full_name) = public._byp_norm(p_member_name) THEN
        v_exact := r.id;
      END IF;
    END IF;
  END LOOP;

  -- Pase 2: fallback prefijo(>=4)+ultimo apellido
  IF v_exact IS NULL AND v_cnt <> 1 THEN
    FOR r IN SELECT id, full_name FROM public.recruits ORDER BY full_name, id
    LOOP
      v_rt := string_to_array(public._byp_norm(r.full_name), ' ');
      CONTINUE WHEN v_rt IS NULL OR array_length(v_rt, 1) <> 2;
      CONTINUE WHEN v_rt[2] <> v_eqlast;
      IF v_rt[1] = v_eq[1] THEN
        v_fb := r.id; EXIT;
      ELSE
        v_minlen := LEAST(length(v_rt[1]), length(v_eq[1]));
        IF v_minlen >= 4 AND substring(v_rt[1] FROM 1 FOR v_minlen) = substring(v_eq[1] FROM 1 FOR v_minlen) THEN
          v_fb := r.id; EXIT;
        END IF;
      END IF;
    END LOOP;
  END IF;

  v_pick := COALESCE(v_exact, CASE WHEN v_cnt = 1 THEN v_first_cand END, v_fb);
  IF v_pick IS NULL THEN RETURN; END IF;

  apply_url        := 'https://bypsolutionsbpo.com/aitrainer/apply'
                    || '?reclutador=' || COALESCE(v_alias, 'daniela')
                    || '&referido='   || v_pick::text;
  referido_id      := v_pick;
  reclutador_alias := COALESCE(v_alias, 'daniela');
  RETURN NEXT;
END;
$functionBody$;

GRANT EXECUTE ON FUNCTION public.get_apply_url(text) TO anon, authenticated;

COMMENT ON FUNCTION public.get_apply_url(text) IS 'Link apply ?reclutador=&referido= por miembro del equipo (runtime)';
