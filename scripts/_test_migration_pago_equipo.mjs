/**
 * Prueba la migracion 20241008000001 (merge de recruit_payment_methods en
 * equipo_empowerlink) en PGlite, con el esquema minimo necesario.
 */
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// PGlite arrastra el binario WASM entero en el stack de cada error de SQL.
const linea = (e) => String((e && e.message) || e).split("\n")[0];
process.on("unhandledRejection", (e) => {
  console.error("\nERROR SQL: " + linea(e));
  process.exit(1);
});

const MIGRATION = "supabase/migrations/20241008000001_equipo_empowerlink_pago_merge.sql";
const sql = fs.readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

let fallos = 0;
const check = (cond, label, extra = "") => {
  console.log(`${cond ? "  ok  " : "  FAIL"} - ${label}${extra ? " -> " + extra : ""}`);
  if (!cond) fallos++;
};

const db = await PGlite.create();

// --- Esquema minimo: solo lo que la migracion toca -------------------------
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
    AS $fn$test_norm$
    SELECT btrim(regexp_replace(
      translate(lower(COALESCE(t, '')),
        'aeiou',
        'aeiou'),
      '[^a-z0-9]+', ' ', 'g'))
    $fn$test_norm$;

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

  -- equipo_empowerlink con la nueva columna origen (antes de la migracion,
  -- la tabla no tiene origen ni las columnas de pago)
  CREATE TABLE public.equipo_empowerlink (
    nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text,
    suppervisot_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
    id uuid, estado text, fuente text, participante_id text, correo_institucional text
  );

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

  -- get_leaderboard stub (the migration creates it, but we need it before)
  CREATE FUNCTION public.get_leaderboard() RETURNS TABLE(recruiter_id uuid, recruiter_name text, recruit_count bigint) LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
  BEGIN
    RETURN QUERY SELECT r.id, r.full_name, COUNT(rec.id)::bigint FROM recruiters r LEFT JOIN recruits rec ON rec.recruiter_id = r.id GROUP BY r.id, r.full_name ORDER BY 3 DESC;
  END;
  $$;
`);

// --- La migracion bajo prueba ----------------------------------------------
await db.exec(sql);
console.log("migracion 20241008000001 aplicada\n");

// --- 1. Estructura: columnas de pago agregadas -------------------------------
console.log("Estructura de equipo_empowerlink");
const cols = await db.query(`
  SELECT column_name FROM information_schema.columns
  WHERE table_schema='public' AND table_name='equipo_empowerlink'
    AND column_name IN ('origen','binance_id','status','skipped','locked','payment_token','locked_at','locked_by','payment_token_used_at','payment_token_rotated_at')
`);
for (const c of ['origen','binance_id','status','skipped','locked','payment_token','locked_at','locked_by','payment_token_used_at','payment_token_rotated_at']) {
  check(cols.rows.some(r => r.column_name === c), `columna '${c}' existe en equipo_empowerlink`);
}

// --- 2. recruit_payment_methods eliminada ------------------------------------
const tableExists = await db.query(`
  SELECT count(*)::int AS n FROM information_schema.tables
  WHERE table_schema='public' AND table_name='recruit_payment_methods'
`);
check(tableExists.rows[0].n === 0, "recruit_payment_methods fue eliminada");

const archiveExists = await db.query(`
  SELECT count(*)::int AS n FROM information_schema.tables
  WHERE table_schema='public' AND table_name='_recruit_payment_methods_archive_20261008'
`);
check(archiveExists.rows[0].n === 1, "archivo _recruit_payment_methods_archive_20261008 existe");

// --- 3. Trigger trg_zz_equipo_pago_ensure reescrito --------------------------
console.log("\nTrigger trg_zz_equipo_pago_ensure");
// Insert with NEW.id IS NOT NULL (quiz flow) -> should skip name matching
const joseIns = await db.query(`
  INSERT INTO public.recruits (id, full_name, recruiter_id) VALUES
    ('a1111111-1111-1111-1111-111111111111', 'Jose Gamez', '11111111-1111-1111-1111-111111111111');
  INSERT INTO public.equipo_empowerlink (nombre, supervisor, id, origen)
  VALUES ('José Gamez Gamez', '11111111-1111-1111-1111-111111111111', 'a1111111-1111-1111-1111-111111111111', 'apply')
  RETURNING id
`);
check(joseIns.rows[0].id === 'a1111111-1111-1111-1111-111111111111',
  "INSERT con id conocido no sobrescribe el recruit", String(joseIns.rows[0].id));

// --- 4. upsert_payment_method_on_apply crea fila en equipo_empowerlink ------
console.log("\nupsert_payment_method_on_apply");
const rt = await db.query(`INSERT INTO public.recruits (full_name) VALUES ('__test_apply__') RETURNING id`);
const rid = rt.rows[0].id;
const up = await db.query(
  `SELECT public.upsert_payment_method_on_apply(p_recruit_id => $1, p_skipped => true, p_source => 'apply') AS res`, [rid]
);
check(up.rows[0].res?.ok === true, "upsert responde ok");

const row = await db.query(`SELECT id, origen, payment_token FROM public.equipo_empowerlink WHERE id = $1`, [rid]);
check(row.rows.length === 1, "fila creada en equipo_empowerlink");
check(row.rows[0].origen === 'apply', "fila queda con origen='apply'");
check(typeof row.rows[0].payment_token === 'string' && row.rows[0].payment_token.length >= 32,
  "payment_token generado", String(row.rows[0].payment_token).length + " chars");

// --- 5. submit_payment_method con token --------------------------------------
console.log("\nsubmit_payment_method");
const tok = row.rows[0].payment_token;

// Token incorrecto
const badTok = await db.query(
  `SELECT public.submit_payment_method($1, 'malo', '99999999') AS res`, [rid]
);
check(badTok.rows[0].res?.ok === false, "token incorrecto rechazado");

// Enviar con token correcto
const sub = await db.query(
  `SELECT public.submit_payment_method($1, $2, ' 4380-3038 ', false, 'standalone') AS res`, [rid, tok]
);
check(sub.rows[0].res?.ok === true, "envio con token correcto aceptado");

const subRow = await db.query(`SELECT binance_id, status, locked FROM public.equipo_empowerlink WHERE id = $1`, [rid]);
check(subRow.rows[0].binance_id === '43803038', "binance_id normalizado", subRow.rows[0].binance_id);
check(subRow.rows[0].status === 'submitted', "status es submitted");
check(subRow.rows[0].locked === true, "locked=true tras enviar");

// Reintento con fila bloqueada
const reLocked = await db.query(
  `SELECT public.submit_payment_method($1, $2, '11111111') AS res`, [rid, tok]
);
check(reLocked.rows[0].res?.ok === false && reLocked.rows[0].res?.reason === 'locked',
  "fila bloqueada rechaza re-edicion");

// --- 6. set_payment_method_lock ----------------------------------------------
console.log("\nset_payment_method_lock");
const unlock = await db.query(`SELECT public.set_payment_method_lock($1, false) AS res`, [rid]);
check(unlock.rows[0].res?.locked === false, "admin desbloquea");
check(unlock.rows[0].res?.ok === true, "respuesta ok");

// Desbloquear no pierde el dato
const stillHas = await db.query(`SELECT binance_id FROM public.equipo_empowerlink WHERE id = $1`, [rid]);
check(stillHas.rows[0].binance_id === '43803038', "desbloquear NO borra binance_id");

// --- 7. list_payment_methods excluye origen='apply' ---------------------------
console.log("\nlist_payment_methods");
const list = await db.query(`SELECT * FROM public.list_payment_methods(false)`);
check(list.rows.every(r => r.recruit_id !== rid), "fila origen='apply' excluida del listado");

// --- 8. get_payment_method enmascara ------------------------------------------
console.log("\nget_payment_method");
const g = await db.query(`SELECT public.get_payment_method($1, $2) AS res`, [rid, tok]);
check(g.rows[0].res?.ok === true, "responde con token correcto");
check(!g.rows[0].res?.binance_masked?.includes('4380'), "binance enmascarado");
check(g.rows[0].res?.binance_masked?.includes('3038'), "ultimos 4 visibles");

// --- 9. rotate_payment_token ---------------------------------------------------
console.log("\nrotate_payment_token");
const rot = await db.query(`SELECT public.rotate_payment_token($1) AS res`, [rid]);
check(rot.rows[0].res?.ok === true, "rota el token");
const oldTok = await db.query(`SELECT public.get_payment_method($1, $2) AS res`, [rid, tok]);
check(oldTok.rows[0].res?.ok === false, "token anterior deja de servir");

// --- 10. Limpieza ---------------------------------------------------------------
await db.exec(`DELETE FROM public.equipo_empowerlink WHERE id = '${rid}'`);
await db.exec(`DELETE FROM public.recruits WHERE full_name = '__test_apply__'`);

console.log(fallos === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);
