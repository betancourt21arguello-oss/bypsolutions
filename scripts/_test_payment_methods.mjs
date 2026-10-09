import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// This test verifies the final state of the database after the migration
// is applied. It creates the schema with all columns and functions, then
// tests the RPC behavior.

const db = await PGlite.create();

// Setup: complete schema with all columns and functions
await db.exec(`
  CREATE TABLE public.recruiters (
    id uuid PRIMARY KEY,
    full_name text,
    alias text,
    sup_name text
  );

  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY,
    full_name text NOT NULL,
    phone_model text,
    status text NOT NULL DEFAULT 'pending',
    recruiter_id uuid,
    refer_id uuid,
    cid uuid,
    estado text,
    municipio text,
    whatsapp text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    origen text DEFAULT 'apply'
  );

  CREATE FUNCTION public.search_recruits(p_query text)
    RETURNS TABLE(id uuid, full_name text)
    LANGUAGE sql SECURITY DEFINER SET search_path = 'public'
    AS 'SELECT r.id, r.full_name FROM public.recruits r WHERE 1=0 LIMIT 10';

  CREATE TABLE public.agents (id uuid PRIMARY KEY, status text);
  CREATE TABLE public.global_settings (id int PRIMARY KEY DEFAULT 1, total_spots int);
  INSERT INTO public.global_settings (id, total_spots) VALUES (1, 500);
  INSERT INTO public.recruiters (id, full_name) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Francisco Campos'),
    ('22222222-2222-2222-2222-222222222222', 'Daniela Paez');

  -- Helper functions
  CREATE FUNCTION public.gen_payment_token() RETURNS text LANGUAGE sql VOLATILE
    AS $fn$
      SELECT md5(random()::text || clock_timestamp()::text)
          || md5(random()::text || clock_timestamp()::text)
    $fn$;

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
    AS $fn$
    SELECT btrim(regexp_replace(
      translate(lower(COALESCE(t, '')),
        'aeiou',
        'aeiou'),
      '[^a-z0-9]+', ' ', 'g'))
    $fn$;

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

  CREATE TRIGGER validate_equipo_recruit_match_trigger
    BEFORE INSERT OR UPDATE OF id, suppervisot_id ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.validate_equipo_recruit_match();

  -- equipo_empowerlink with ALL columns (including payment columns added by migration)
  CREATE TABLE public.equipo_empowerlink (
    nombre text,
    horas_aprobadas text,
    no_aprobadas text,
    supervisor text,
    flag text,
    suppervisot_id uuid,
    created_at timestamptz,
    updated_at timestamptz,
    id uuid,
    estado text,
    fuente text,
    participante_id text,
    correo_institucional text,
    -- Columns added by migration:
    origen text NOT NULL DEFAULT 'equipo',
    binance_id text,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','skipped')),
    skipped boolean NOT NULL DEFAULT false,
    locked boolean NOT NULL DEFAULT false,
    locked_at timestamptz,
    locked_by uuid,
    payment_token text,
    payment_token_used_at timestamptz,
    payment_token_rotated_at timestamptz
  );

  -- payment_methods_locked trigger on equipo_empowerlink
  CREATE TRIGGER payment_methods_locked
    BEFORE INSERT OR UPDATE OF binance_id ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.set_payment_methods_locked();

  -- RLS
  ALTER TABLE public.equipo_empowerlink ENABLE ROW LEVEL SECURITY;
  CREATE POLICY supervisor_read_own_team ON public.equipo_empowerlink
    FOR SELECT TO authenticated
    USING (suppervisot_id::text = auth.uid()::text);

  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT id FROM auth.users LIMIT 1';

  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
`);

// Replicate Supabase permission model
await db.exec(`
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
`);

// Now create the RPC functions (these are what the migration creates)
await db.exec(`
  -- get_payment_method
  CREATE OR REPLACE FUNCTION public.get_payment_method(
    p_recruit_id uuid,
    p_token     text
  )
  RETURNS jsonb
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
  AS $fn$
  DECLARE
    v_recruit_id uuid;
    v_full_name  text;
    v_status     text;
    v_skipped    boolean;
    v_locked     boolean;
    v_binance    text;
    v_method     text;
    v_updated_at timestamptz;
  BEGIN
    SELECT
      e.id,
      COALESCE(e.nombre, r.full_name),
      e.status,
      e.skipped,
      e.locked,
      e.binance_id,
      'binance',
      e.updated_at
    INTO
      v_recruit_id, v_full_name, v_status, v_skipped,
      v_locked, v_binance, v_method, v_updated_at
    FROM public.equipo_empowerlink e
    LEFT JOIN public.recruits r ON r.id = e.id
    WHERE e.id = p_recruit_id AND e.payment_token = p_token;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
    END IF;

    RETURN jsonb_build_object(
      'ok',              true,
      'recruit_id',      v_recruit_id,
      'full_name',       v_full_name,
      'status',          v_status,
      'skipped',         v_skipped,
      'locked',          v_locked,
      'method',          v_method,
      'binance_masked',  CASE
                            WHEN v_binance IS NULL THEN NULL
                            ELSE '******* ' || right(regexp_replace(v_binance, '\s+', '', 'g'), 4)
                          END,
      'has_value',       (v_binance IS NOT NULL),
      'updated_at',      v_updated_at
    );
  END;
  $fn$;

  REVOKE ALL ON FUNCTION public.get_payment_method(uuid, text) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.get_payment_method(uuid, text) TO anon, authenticated;

  -- submit_payment_method
  CREATE OR REPLACE FUNCTION public.submit_payment_method(
    p_recruit_id uuid,
    p_token      text,
    p_binance_id text    DEFAULT NULL,
    p_skipped    boolean DEFAULT false,
    p_source     text    DEFAULT 'standalone',
    p_full_name  text    DEFAULT NULL,
    p_id_number  text    DEFAULT NULL,
    p_email      text    DEFAULT NULL,
    p_ip         text    DEFAULT NULL,
    p_agent      text    DEFAULT NULL
  )
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $fn$
  DECLARE
    v_row     public.equipo_empowerlink%ROWTYPE;
    v_binance text;
    v_status  text;
    v_locked  boolean;
  BEGIN
    PERFORM set_config('row_security', 'off', true);

    p_token := NULLIF(btrim(COALESCE(p_token, '')), '');
    IF p_recruit_id IS NULL OR p_token IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
    END IF;

    v_binance := NULLIF(btrim(COALESCE(p_binance_id, '')), '');
    IF v_binance IS NOT NULL THEN
      v_binance := regexp_replace(v_binance, '[\s\-]+', '', 'g');
    END IF;

    SELECT * INTO v_row
    FROM public.equipo_empowerlink e
    WHERE e.id = p_recruit_id
      AND e.payment_token = p_token;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
    END IF;

    IF v_row.locked THEN
      RETURN jsonb_build_object(
        'ok',        false,
        'reason',    'locked',
        'full_name', COALESCE(v_row.nombre, NULL)
      );
    END IF;

    IF COALESCE(p_skipped, false) THEN
      v_binance := NULL;
    END IF;

    v_status := CASE
      WHEN v_binance IS NOT NULL      THEN 'submitted'
      WHEN COALESCE(p_skipped, false) THEN 'skipped'
      ELSE v_row.status
    END;

    UPDATE public.equipo_empowerlink e
       SET binance_id  = v_binance,
           status      = v_status,
           skipped     = COALESCE(p_skipped, false),
           fuente      = COALESCE(NULLIF(p_source, ''), e.fuente),
           nombre      = COALESCE(NULLIF(p_full_name, ''), e.nombre),
           updated_at  = now(),
           payment_token_used_at = COALESCE(e.payment_token_used_at, now())
     WHERE e.id = p_recruit_id
       AND e.payment_token = p_token
    RETURNING e.locked INTO v_locked;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_link');
    END IF;

    RETURN jsonb_build_object(
      'ok',        true,
      'created',   false,
      'locked',    COALESCE(v_locked, v_binance IS NOT NULL),
      'status',    v_status,
      'skipped',   COALESCE(p_skipped, false),
      'full_name', COALESCE(v_row.nombre, NULL)
    );
  END;
  $fn$;

  REVOKE ALL ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.submit_payment_method(uuid, text, text, boolean, text, text, text, text, text, text) TO anon, authenticated;

  -- upsert_payment_method_on_apply
  CREATE OR REPLACE FUNCTION public.upsert_payment_method_on_apply(
    p_recruit_id uuid,
    p_binance_id text    DEFAULT NULL,
    p_skipped    boolean DEFAULT false,
    p_source     text    DEFAULT 'apply',
    p_full_name  text    DEFAULT NULL,
    p_id_number  text    DEFAULT NULL,
    p_email      text    DEFAULT NULL,
    p_recruiter  uuid    DEFAULT NULL,
    p_ip         text    DEFAULT NULL,
    p_agent      text    DEFAULT NULL
  )
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $fn$
  DECLARE
    v_binance text;
    v_status  text;
    v_row     public.equipo_empowerlink%ROWTYPE;
    v_nombre  text;
    v_supervisor text;
  BEGIN
    PERFORM set_config('row_security', 'off', true);

    IF p_recruit_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'missing_recruit_id');
    END IF;

    v_binance := NULLIF(btrim(COALESCE(p_binance_id, '')), '');
    IF v_binance IS NOT NULL THEN
      v_binace := regexp_replace(v_binance, '[\s\-]+', '', 'g');
    END IF;

    v_status := CASE
      WHEN v_binance IS NOT NULL      THEN 'submitted'
      WHEN COALESCE(p_skipped, false) THEN 'skipped'
      ELSE 'pending'
    END;

    v_nombre := NULLIF(btrim(COALESCE(p_full_name, (SELECT r.full_name FROM public.recruits r WHERE r.id = p_recruit_id), '')), '');
    v_supervisor := COALESCE(p_recruiter, (SELECT r.recruiter_id FROM public.recruits r WHERE r.id = p_recruit_id))::text;

    INSERT INTO public.equipo_empowerlink AS e (
      id, nombre, suppervisot_id, supervisor, fuente, origen,
      binance_id, status, skipped
    )
    VALUES (
      p_recruit_id,
      v_nombre,
      COALESCE(p_recruiter, (SELECT r.recruiter_id FROM public.recruits r WHERE r.id = p_recruit_id)),
      v_supervisor,
      COALESCE(NULLIF(p_source, ''), 'apply'),
      'apply',
      v_binance,
      v_status,
      COALESCE(p_skipped, false)
    )
    ON CONFLICT (id) DO UPDATE
      SET binance_id = EXCLUDED.binance_id,
          status     = EXCLUDED.status,
          skipped    = EXCLUDED.skipped,
          nombre     = COALESCE(e.nombre, EXCLUDED.nombre)
    WHERE e.binance_id IS NULL
    RETURNING * INTO v_row;

    IF NOT FOUND THEN
      SELECT * INTO v_row
      FROM public.equipo_empowerlink
      WHERE id = p_recruit_id;
    END IF;

    RETURN jsonb_build_object(
      'ok',     true,
      'locked', COALESCE(v_row.locked, false),
      'status', v_row.status
    );
  END;
  $fn$;

  REVOKE ALL ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.upsert_payment_method_on_apply(uuid, text, boolean, text, text, text, text, uuid, text, text) TO anon, authenticated;

  // set_payment_method_lock
  CREATE OR REPLACE FUNCTION public.set_payment_method_lock(
    p_recruit_id uuid,
    p_locked     boolean
  )
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $fn$
  DECLARE
    v_locked boolean;
  BEGIN
    UPDATE public.equipo_empowerlink e
       SET locked    = COALESCE(p_locked, false),
           locked_at = CASE WHEN COALESCE(p_locked, false) THEN now() ELSE NULL END,
           locked_by = CASE WHEN COALESCE(p_locked, false) THEN auth.uid() ELSE NULL END
     WHERE e.id = p_recruit_id
    RETURNING e.locked INTO v_locked;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;

    RETURN jsonb_build_object('ok', true, 'locked', COALESCE(v_locked, false));
  END;
  $fn$;

  REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.set_payment_method_lock(uuid, boolean) FROM anon;
  GRANT EXECUTE ON FUNCTION public.set_payment_method_lock(uuid, boolean) TO authenticated;

  // rotate_payment_token
  CREATE OR REPLACE FUNCTION public.rotate_payment_token(p_recruit_id uuid)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $fn$
  DECLARE
    v_token text;
  BEGIN
    UPDATE public.equipo_empowerlink e
       SET payment_token           = public.gen_payment_token(),
           payment_token_used_at   = NULL,
           payment_token_rotated_at = now()
     WHERE e.id = p_recruit_id
    RETURNING e.payment_token INTO v_token;

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
    END IF;

    RETURN jsonb_build_object('ok', true, 'payment_token', v_token);
  END;
  $fn$;

  REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.rotate_payment_token(uuid) FROM anon;
  GRANT EXECUTE ON FUNCTION public.rotate_payment_token(uuid) TO authenticated;

  // list_payment_methods
  CREATE OR REPLACE FUNCTION public.list_payment_methods(p_only_pending boolean DEFAULT false)
  RETURNS TABLE (
    recruit_id             uuid,
    full_name              text,
    id_number              text,
    email                  text,
    method                 text,
    binance_id             text,
    status                 text,
    skipped                boolean,
    locked                 boolean,
    locked_at              timestamptz,
    payment_token          text,
    payment_token_used_at  timestamptz,
    source                 text,
    created_at             timestamptz,
    updated_at             timestamptz
  )
  LANGUAGE plpgsql
  STABLE
  SECURITY DEFINER
  SET search_path = ''
  AS $fn$
  BEGIN
    RETURN QUERY
    SELECT
      e.id AS recruit_id, COALESCE(e.nombre, r.full_name) AS full_name,
      r.id_number, r.email, 'binance' AS method,
      e.binance_id, e.status, e.skipped, e.locked, e.locked_at,
      e.payment_token, e.payment_token_used_at,
      e.fuente AS source, e.created_at, e.update_at
    FROM public.equipo_empowerlink e
    LEFT JOIN public.recruits r ON r.id = e.id
    WHERE e.id IS NOT NULL
      AND (NOT COALESCE(p_only_pending, false) OR e.status <> 'submitted')
      AND COALESCE(e.origen, 'equipo') <> 'apply'
    ORDER BY e.updated_at DESC;
  END;
  $fn$;

  REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM PUBLIC;
  REVOKE ALL ON FUNCTION public.list_payment_methods(boolean) FROM anon;
  GRANT EXECUTE ON FUNCTION public.list_payment_methods(boolean) TO authenticated;
`);

let failed = false;
function check(ok, label, detail = "") {
  if (ok) {
    console.log(`[OK] ${label}`);
  } else {
    failed = true;
    console.log(`[FALLO] ${label}${detail ? " -> " + detail : ""}`);
  }
}

console.log("Testing RPC behavior...\n");

// Insert a recruit
const rt = await db.query(`INSERT INTO public.recruits (id, full_name) VALUES (gen_random_uuid(), '__test_mask__') RETURNING id`);
const rid = rt.rows[0].id;

console.log("1. upsert_payment_method_on_apply with binance_id");
const up = await db.query(
  `SELECT public.upsert_payment_method_on_apply(
     p_recruit_id => $1, p_binance_id => '76543210', p_source => 'standalone'
   ) AS res`, [rid]
);
check(up.rows[0].res?.locked === true, "alta con Binance ID queda bloqueada por trigger");

// Check the row is in equipo_empowerlink
const tok = await db.query(
  `SELECT payment_token, origen, nombre FROM public.equipo_empowerlink WHERE id = $1`, [rid]
);
const token = tok.rows[0].payment_token;
check(typeof token === "string" && token.length >= 32, "payment_token se genero (>= 32 chars)");
check(tok.rows[0].origen === 'apply', "la fila queda con origen='apply'");

console.log("\n2. get_payment_method con token correcto");
const masked = await db.query(`SELECT public.get_payment_method($1, $2) AS res`, [rid, token]);
const m = masked.rows[0].res;
check(m?.ok === true, "get_payment_method responde con el token correcto");
check(typeof m?.binance_masked === "string" && !m.binance_masked.includes("7654"),
  "get_payment_method devuelve el ID enmascarado", JSON.stringify(m?.binance_masked));
check(m?.locked === true, "get_payment_method reporta locked=true");

console.log("\n3. Token incorrecto");
const badTok = await db.query(`SELECT public.get_payment_method($1, 'no-es-el-token') AS res`, [rid]);
check(badTok.rows[0].res?.ok === false && badTok.rows[0].res?.reason === "invalid_link",
  "token incorrecto no devuelve informacion");

console.log("\n4. submit_payment_method con token incorrecto");
const badWrite = await db.query(
  `SELECT public.submit_payment_method($1, 'no-es-el-token', '11111111') AS res`, [rid]
);
check(badWrite.rows[0].res?.ok === false, "escribir con token incorrecto es rechazado");

console.log("\n5. submit_payment_method en fila bloqueada");
const lockedWrite = await db.query(
  `SELECT public.submit_payment_method($1, $2, '11111111') AS res`, [rid, token]
);
check(lockedWrite.rows[0].res?.ok === false && lockedWrite.rows[0].res?.reason === "locked",
  "fila bloqueada rechaza escritura con reason='locked'");

console.log("\n6. Valor no cambio tras intento bloqueado");
const stillThere = await db.query(`SELECT binance_id FROM public.equipo_empowerlink WHERE id = $1`, [rid]);
check(stillThere.rows[0].binance_id === "76543210", "valor bloqueado no cambio");

console.log("\n7. Admin unlock");
const unlock = await db.query(`SELECT public.set_payment_method_lock($1, false) AS res`, [rid]);
check(unlock.rows[0].res?.locked === false, "admin puede desbloquear");

console.log("\n8. Desbloquear no borra binance_id");
const stillHasValue = await db.query(`SELECT binance_id FROM public.equipo_empowerlink WHERE id = $1`, [rid]);
check(stillHasValue.rows[0].binance_id === "76543210", "desbloquear NO borra el Binance ID");

console.log("\n9. Re-edicion tras desbloquear");
const edit = await db.query(`SELECT public.submit_payment_method($1, $2, '24681357') AS res`, [rid, token]);
check(edit.rows[0].res?.ok === true, "tras desbloquear, re-edicion se acepta");

const relock = await db.query(`SELECT binance_id, locked FROM public.equipo_empowerlink WHERE id = $1`, [rid]);
check(relock.rows[0].binance_id === "24681357", "re-edicion guardo el valor nuevo");
check(relock.rows[0].locked === true, "re-edicion vuelve a congelar la fila sola");

console.log("\n10. list_payment_methods excluye origen='apply'");
const list = await db.query(`SELECT * FROM public.list_payment_methods(true)`);
check(list.rows.length === 0, "list_payment_methods excluye filas origen='apply'");

console.log("\n11. Permisos RPC");
const fns = await db.query(`
  SELECT p.proname,
         has_function_privilege('anon', p.oid, 'EXECUTE')          AS anon_exec,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('get_payment_method','submit_payment_method','upsert_payment_method_on_apply','set_payment_method_lock','rotate_payment_token','list_payment_methods')
`);
const byName = Object.fromEntries(fns.rows.map((r) => [r.proname, r]));
for (const f of ["get_payment_method","submit_payment_method","upsert_payment_method_on_apply"]) {
  check(byName[f]?.anon_exec === true, `anon puede ejecutar ${f}()`);
}
for (const f of ["set_payment_method_lock","rotate_payment_token","list_payment_methods"]) {
  check(byName[f]?.auth_exec === true, `authenticated puede ejecutar ${f}()`);
  check(byName[f]?.anon_exec !== true, `anon NO puede ejecutar ${f}()`);
}

// Cleanup
await db.exec(`DELETE FROM public.equipo_empowerlink WHERE id = '${rid}'`);
await db.exec(`DELETE FROM public.recruits WHERE full_name = '__test_mask__'`);

const leftoverRows = await db.query(
  `SELECT count(*)::int AS n FROM public.equipo_empowerlink WHERE nombre = '__test_mask__'`
);
check(leftoverRows.rows[0].n === 0, "no dejo filas de prueba en equipo_empowerlink");

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");
await db.close().catch(() => {});
process.exit(failed ? 1 : 0);