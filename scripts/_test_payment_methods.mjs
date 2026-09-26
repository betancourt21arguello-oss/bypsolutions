import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// Aplica la migracion 00049 ENTERA, tal cual la leeria `supabase db push`.
// El bloque `DO $verify$` de la migracion ya ejercita el flujo real (alta,
// token incorrecto, candado, rechazo, desbloqueo, re-edicion, enmascarado y
// limpieza), asi que si el SQL tiene un error de plpgsql esta llamada falla
// aqui y no en produccion.
const MIGRATION = "supabase/migrations/20240101000049_recruit_payment_methods.sql";

const sql = fs.readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

const db = await PGlite.create();

// La tabla `recruits` es la que ya existe en produccion (la crean las
// migraciones 00004-00006). El test la declara aqui, antes de aplicar la
// 00049, porque la nueva tabla tiene una FK que la referencia y Postgres
// necesita resolverla al crear.
await db.exec(`
  CREATE TABLE IF NOT EXISTS public.recruits (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name   text NOT NULL,
    phone_model text NOT NULL DEFAULT 'unknown',
    email       text
  );

  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS 'SELECT id FROM auth.users LIMIT 1';

  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated;
    END IF;
  END $$;
`);

// REPLICA el estado de permisos de una base de Supabase REAL.
//
// Esto es lo que hacia que el test pasara en falso. Supabase no deja las
// funciones con el permiso por defecto de Postgres (solo PUBLIC): trae un
// GRANT blanket y un ALTER DEFAULT PRIVILEGES, de modo que `anon` recibe
// EXECUTE DIRECTO sobre toda funcion nueva del schema public. Con solo
// `REVOKE FROM PUBLIC` el rol `anon` conservaba el permiso y los RPC de
// administracion se ejecutaban de verdad (comprobado en produccion:
// respondian HTTP 200 con {"reason":"not_found"}).
//
// Se replica aqui, en un `exec` aparte porque los roles tienen que existir
// ANTES del GRANT, para que el test sea representativo: si alguien vuelve a
// quitar el `REVOKE ... FROM anon`, el test tiene que FALLAR.
await db.exec(`
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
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

// --- 1. La migracion aplica limpia (incluye el DO $verify$) -----------------
try {
  await db.exec(sql);
  check(true, "la migracion 00049 se aplica completa, incluido el DO $verify$ de verificacion");
} catch (e) {
  failed = true;
  console.log("[FALLO] la migracion no aplica:", e.message);
  console.log("        (si falla aqui, el error SQL exacto esta arriba)");
}

// --- 2. Idempotente: aplicarla dos veces no puede fallar -------------------
try {
  await db.exec(sql);
  check(true, "es idempotente (segunda aplicacion sin error)");
} catch (e) {
  failed = true;
  console.log("[FALLO] no es idempotente:", e.message);
}

// --- 3. No dejo filas de prueba -------------------------------------------
const leftovers = await db.query(
  `SELECT count(*)::int AS n FROM public.recruit_payment_methods`
);
check(
  leftovers.rows[0].n === 0,
  "no dejo filas de prueba en recruit_payment_methods",
  `hay ${leftovers.rows[0].n}`
);

const leftoversRecruits = await db.query(
  `SELECT count(*)::int AS n FROM public.recruits WHERE full_name = '__smoke_test_pago__'`
);
check(leftoversRecruits.rows[0].n === 0, "no dejo recruits de prueba", `hay ${leftoversRecruits.rows[0].n}`);

// --- 4. Estructura esperada ----------------------------------------------
const cols = await db.query(`
  SELECT column_name FROM information_schema.columns
  WHERE table_schema='public' AND table_name='recruit_payment_methods'
`);
const colNames = cols.rows.map((r) => r.column_name);
for (const c of [
  "recruit_id",
  "binance_id",
  "status",
  "skipped",
  "locked",
  "locked_at",
  "locked_by",
  "payment_token",
  "source",
]) {
  check(colNames.includes(c), `columna '${c}' presente`);
}

// UNIQUE en recruit_id: es lo que convierte el guardado en un UPSERT y evita
// filas duplicadas si el candidato vuelve a abrir el portal.
const uniq = await db.query(`
  SELECT count(*)::int AS n FROM pg_constraint
  WHERE conrelid = 'public.recruit_payment_methods'::regclass AND contype = 'u'
`);
check(uniq.rows[0].n >= 1, "recruit_id tiene restriccion UNIQUE (UPSERT sin duplicados)");

// El candado se deriva con BEFORE UPDATE **OF binance_id**. Si alguien lo
// cambia a BEFORE UPDATE, el desbloqueo del admin se borraria solo en el
// siguiente update de cualquier columna.
const trig = await db.query(`
  SELECT pg_get_triggerdef(oid) AS def
  FROM pg_trigger
  WHERE tgrelid = 'public.recruit_payment_methods'::regclass
    AND tgname = 'payment_methods_locked'
    AND NOT tgisinternal
`);
const trigDef = trig.rows[0]?.def || "";
check(
  /UPDATE OF binance_id/i.test(trigDef),
  "el trigger del candado es BEFORE INSERT OR UPDATE OF binance_id",
  trigDef
);

// --- 5. RLS: anon NO puede escribir directo --------------------------------
// Si anon tuviera INSERT/UPDATE, alguien podria saltarse el candado del RPC.
const anonPolicies = await db.query(`
  SELECT count(*)::int AS n FROM pg_policies
  WHERE schemaname='public' AND tablename='recruit_payment_methods'
    AND policyname LIKE '%anon%'
`);
check(anonPolicies.rows[0].n === 0, "anon no tiene ninguna politica RLS sobre la tabla");

const rlsOn = await db.query(`
  SELECT relrowsecurity AS on FROM pg_class
  WHERE oid = 'public.recruit_payment_methods'::regclass
`);
check(rlsOn.rows[0].on === true, "RLS esta habilitada en recruit_payment_methods");

// --- 6. Funciones con los permisos correctos ------------------------------
const fns = await db.query(`
  SELECT p.proname,
         has_function_privilege('anon', p.oid, 'EXECUTE')          AS anon_exec,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (
      'get_payment_method',
      'submit_payment_method',
      'upsert_payment_method_on_apply',
      'set_payment_method_lock',
      'rotate_payment_token',
      'list_payment_methods'
    )
`);
const byName = Object.fromEntries(fns.rows.map((r) => [r.proname, r]));
for (const f of [
  "get_payment_method",
  "submit_payment_method",
  "upsert_payment_method_on_apply",
]) {
  check(byName[f]?.anon_exec === true, `anon puede ejecutar ${f}() (candidato sin cuenta)`);
}
for (const f of ["set_payment_method_lock", "rotate_payment_token", "list_payment_methods"]) {
  check(byName[f]?.auth_exec === true, `authenticated puede ejecutar ${f}() (panel)`);
  // El candado solo lo mueve alguien con sesion: si anon tambien pudiera, el
  // candidato se desbloquearia solo y el candado no serviria de nada.
  check(
    byName[f]?.anon_exec !== true,
    `anon NO puede ejecutar ${f}() (el candado no es saltable por el candidato)`
  );
}

// --- 7. Comportamiento real, independentemente del DO $verify$ ------------
// La migracion ya lo comprueba, pero lo repetimos aqui para que el test
// falle con un mensaje claro si alguien relaja el candado.
const rt = await db.query(
  `INSERT INTO public.recruits (full_name) VALUES ('__test_mask__') RETURNING id`
);
const rid = rt.rows[0].id;

const up = await db.query(
  `SELECT public.upsert_payment_method_on_apply(
     p_recruit_id => $1, p_binance_id => '76543210', p_source => 'standalone'
   ) AS res`,
  [rid]
);
check(up.rows[0].res?.locked === true, "un alta con Binance ID queda bloqueada por el trigger");

const tok = await db.query(
  `SELECT payment_token FROM public.recruit_payment_methods WHERE recruit_id = $1`,
  [rid]
);
const token = tok.rows[0].payment_token;
check(typeof token === "string" && token.length >= 32, "el payment_token se genero (>= 32 chars)");

const masked = await db.query(`SELECT public.get_payment_method($1, $2) AS res`, [rid, token]);
const m = masked.rows[0].res;
check(m?.ok === true, "get_payment_method responde con el token correcto");
check(
  typeof m?.binance_masked === "string" && !m.binance_masked.includes("7654"),
  "get_payment_method devuelve el ID enmascarado",
  JSON.stringify(m?.binance_masked)
);
check(m?.locked === true, "get_payment_method reporta locked=true");

// Un token inventado no revela ni siquiera el nombre del candidato.
const badTok = await db.query(`SELECT public.get_payment_method($1, 'no-es-el-token') AS res`, [rid]);
check(
  badTok.rows[0].res?.ok === false && badTok.rows[0].res?.reason === "invalid_link",
  "un token incorrecto no devuelve informacion alguna"
);

const badWrite = await db.query(
  `SELECT public.submit_payment_method($1, 'no-es-el-token', '11111111') AS res`,
  [rid]
);
check(badWrite.rows[0].res?.ok === false, "escribir con token incorrecto es rechazado");

// Y con el token correcto tampoco, porque la fila ya quedo bloqueada.
const lockedWrite = await db.query(
  `SELECT public.submit_payment_method($1, $2, '11111111') AS res`,
  [rid, token]
);
check(
  lockedWrite.rows[0].res?.ok === false && lockedWrite.rows[0].res?.reason === "locked",
  "una fila bloqueada rechaza la escritura con reason='locked'"
);

const stillThere = await db.query(
  `SELECT binance_id FROM public.recruit_payment_methods WHERE recruit_id = $1`,
  [rid]
);
check(stillThere.rows[0].binance_id === "76543210", "el valor bloqueado no cambio tras el intento");

// El ciclo completo del panel: desbloquear -> editar -> se recongela.
const unlock = await db.query(`SELECT public.set_payment_method_lock($1, false) AS res`, [rid]);
check(unlock.rows[0].res?.locked === false, "el admin puede desbloquear");

const stillHasValue = await db.query(
  `SELECT binance_id FROM public.recruit_payment_methods WHERE recruit_id = $1`,
  [rid]
);
check(stillHasValue.rows[0].binance_id === "76543210", "desbloquear NO borra el Binance ID");

const edit = await db.query(`SELECT public.submit_payment_method($1, $2, '24681357') AS res`, [rid, token]);
check(edit.rows[0].res?.ok === true, "tras desbloquear, la re-edicion se acepta");

const relock = await db.query(
  `SELECT binance_id, locked FROM public.recruit_payment_methods WHERE recruit_id = $1`,
  [rid]
);
check(relock.rows[0].binance_id === "24681357", "la re-edicion guardo el valor nuevo");
check(relock.rows[0].locked === true, "la re-edicion vuelve a congelar la fila sola");

await db.exec(`DELETE FROM public.recruits WHERE full_name = '__test_mask__'`);

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");

// PGlite corre Postgres en un WASM con timers propios. Al morir el proceso,
// Node y ese WASM se desregistran a la vez y libuv aborta con
// "Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)" en Windows. Es ruido
// del teardown, no del test.
await db.close().catch(() => {});
process.exit(failed ? 1 : 0);
