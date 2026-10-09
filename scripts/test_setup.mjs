import { PGlite } from '@electric-sql/pglite';
const db = await PGlite.create();
try {
  await db.exec(`
  CREATE TABLE public.recruiters (id uuid PRIMARY KEY, full_name text, alias text, sup_name text);
  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    phone_model text NOT NULL DEFAULT 'unknown',
    status text NOT NULL DEFAULT 'pending',
    recruiter_id uuid,
    refer_id uuid,
    cid uuid,
    estado text,
    municipio text,
    whatsapp text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE FUNCTION public.search_recruits(p_query text)
    RETURNS TABLE(id uuid, full_name text)
    LANGUAGE sql SECURITY DEFINER SET search_path = 'public'
    AS 'SELECT r.id, r.full_name FROM public.recruits r WHERE 1=0 LIMIT 10';
  CREATE TABLE public.agents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text);
  CREATE TABLE public.global_settings (id int PRIMARY KEY DEFAULT 1, total_spots int);
  INSERT INTO public.global_settings (id, total_spots) VALUES (1, 500);
  INSERT INTO public.recruiters (id, full_name) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Francisco Campos'),
    ('22222222-2222-2222-2222-222222222222', 'Daniela Paez');

  -- Helper functions the migration depends on
  CREATE FUNCTION public.gen_payment_token() RETURNS text LANGUAGE sql VOLATILE
    AS 'SELECT md5(random()::text || clock_timestamp()::text) || md5(gen_random_uuid()::text || clock_timestamp()::text)';

  CREATE FUNCTION public.set_payment_methods_locked() RETURNS trigger LANGUAGE plpgsql AS $fn$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      NEW.locked := (NEW.binance_id IS NOT NULL);
      IF NEW.locked THEN
        NEW.locked_at := COALESCE(NEW.locked_at, now());
      END IF;
      RETURN NEW;
    END IF;
    NEW.locked := (NEW.binance_id IS NOT NULL);
    IF NEW.locked THEN
      NEW.locked_at := now();
    ELSE
      NEW.locked_at := NULL;
    END IF;
    NEW.locked_by := NULL;
    RETURN NEW;
  END;
  $fn$;

  CREATE FUNCTION public._byp_pago_norm(t text) RETURNS text LANGUAGE sql IMMUTABLE
    AS $test_norm$
    SELECT btrim(regexp_replace(
      translate(lower(COALESCE(t, '')),
        'aeiou',
        'aeiou'),
      '[^a-z0-9]+', ' ', 'g'))
    $test_norm$;

  CREATE FUNCTION public._byp_es_placeholder(t text) RETURNS boolean LANGUAGE sql IMMUTABLE
    AS $fn$
    SELECT public._byp_pago_norm(t) ~ '^asesor comercial [0-9]+$'
    $fn$;

  CREATE FUNCTION public._byp_match_nombre(p_nombre text, p_supervisor uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $fn$
  WITH e AS (
    SELECT public._byp_pago_norm(p_nombre) AS norm,
           string_to_array(public._byp_pago_norm(p_nombre), ' ') AS tok
  ), c AS (
    SELECT r.id, r.recruiter_id, public._byp_pago_norm(r.full_name) AS norm,
           string_to_array(public._byp_pago_norm(r.full_name), ' ') AS tok,
           (SELECT count(*) FROM unnest(string_to_array(public._byp_pago_norm(r.full_name), ' ')) t WHERE t = ANY (e.tok)) AS dentro,
           (SELECT count(*) FROM unnest(e.tok) t WHERE t = ANY (string_to_array(public._byp_pago_norm(r.full_name), ' '))) AS fuera
    FROM public.recruits r, e
    WHERE public._byp_pago_norm(r.full_name) <> '' AND (e.tok IS NOT NULL)
  )
  SELECT id FROM c
  WHERE (dentro = array_length(tok, 1) AND fuera > 0) OR (fuera = array_length((SELECT tok FROM e), 1))
  ORDER BY (recruiter_id IS NOT DISTINCT FROM p_supervisor) DESC, length(norm) DESC, id LIMIT 1
  $fn$;

  -- Trigger that syncs suppervisot_id from supervisor text
  CREATE FUNCTION public.trg_sync_equipo_empowerlink_suppervisot_id() RETURNS trigger LANGUAGE plpgsql AS $fn$
  BEGIN
    BEGIN
      NEW.suppervisot_id := NEW.supervisor::uuid;
    EXCEPTION WHEN OTHERS THEN
      NEW.suppervisot_id := NULL;
    END;
    RETURN NEW;
  END;
  $fn$;

  CREATE TRIGGER trg_sync_equipo_empowerlink_suppervisot_id
    BEFORE INSERT OR UPDATE OF supervisor ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_equipo_empowerlink_suppervisot_id();

  CREATE FUNCTION public.update_equipo_empowerlink_updated_at() RETURNS trigger LANGUAGE plpgsql AS $fn$
  BEGIN
    NEW.updated_at = now();
    RETURN NEW;
  END;
  $fn$;

  CREATE TRIGGER equipo_empowerlink_updated_at
    BEFORE UPDATE ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.update_equipo_empowerlink_updated_at();

  -- El validador REAL de produccion (del dashboard)
  CREATE FUNCTION public.validate_equipo_recruit_match() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
  DECLARE rr uuid;
  BEGIN
    IF NEW.id IS NULL THEN RETURN NEW; END IF;
    SELECT r.recruiter_id INTO rr FROM public.recruits r WHERE r.id = NEW.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'El id seleccionado no existe en public.recruits'; END IF;
    IF NEW.suppervisot_id IS DISTINCT FROM rr THEN
      RAISE EXCEPTION 'El recruit seleccionado no pertenece al recruiter_id/suppervisot_id de esta fila';
    END IF;
    RETURN NEW;
  END;
  $fn$;

  -- equipo_empowerlink con la nueva columna origen (antes de la migracion,
  -- la tabla no tiene origen ni las columnas de pago)
  CREATE TABLE public.equipo_empowerlink (
    nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text,
    suppervisot_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
    id uuid, estado text, fuente text, participante_id text, correo_institucional text
  );

  CREATE TRIGGER validate_equipo_recruit_match_trigger
    BEFORE INSERT OR UPDATE OF id, suppervisot_id ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.validate_equipo_recruit_match();

  -- Trigger that syncs suppervisot_id from supervisor text
  CREATE FUNCTION public.trg_sync_equipo_empowerlink_suppervisot_id() RETURNS trigger LANGUAGE plpgsql AS $fn$
  BEGIN
    BEGIN
      NEW.suppervisot_id := NEW.supervisor::uuid;
    EXCEPTION WHEN OTHERS THEN
      NEW.suppervisot_id := NULL;
    END;
    RETURN NEW;
  END;
  $fn$;

  CREATE TRIGGER trg_sync_equipo_empowerlink_suppervisot_id
    BEFORE INSERT OR UPDATE OF supervisor ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_equipo_empowerlink_suppervisot_id();

  CREATE FUNCTION public.update_equipo_empowerlink_updated_at() RETURNS trigger LANGUAGE plpgsql AS $fn$
  BEGIN
    NEW.updated_at = now();
    RETURN NEW;
  END;
  $fn$;

  CREATE TRIGGER equipo_empowerlink_updated_at
    BEFORE UPDATE ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.update_equipo_empowerlink_updated_at();

  -- recruit_payment_methods sera creada por el fixture de test pero eliminada
  -- por la migracion. La creamos como tabla minima para probar que la
  -- migracion la archiva y elimina.
  CREATE TABLE public.recruit_payment_methods (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recruit_id uuid NOT NULL UNIQUE,
    full_name text, id_number text, email text,
    method text NOT NULL DEFAULT 'binance',
    binance_id text,
    status text NOT NULL DEFAULT 'pending',
    skipped boolean NOT NULL DEFAULT false,
    locked boolean NOT NULL DEFAULT false,
    locked_at timestamptz,
    locked_by uuid,
    payment_token text NOT NULL DEFAULT 'tok_simulado',
    payment_token_used_at timestamptz,
    payment_token_rotated_at timestamptz,
    source text NOT NULL DEFAULT 'apply',
    recruiter_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  `);
  console.log('Setup OK');
  
  // Now check if table exists
  const t = await db.query(`SELECT 1 FROM information_schema.tables WHERE table_name='equipo_empowerlink'`);
  console.log('Table exists:', t.rows[0]);
  
  // Now apply migration
  console.log('Applying migration...');
  const fs = await import('fs');
  const sql = fs.readFileSync('D:/crm byp solutions/supabase/migrations/20241008000001_equipo_empowerlink_pago_merge.sql', 'utf8');
  await db.exec(sql);
  console.log('Migration applied');
} catch(e) {
  console.log('Error:', e.message.split('\n')[0]);
}
await db.close().catch(() => {});