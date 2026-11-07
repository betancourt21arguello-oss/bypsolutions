// Banco de pruebas de la migracion 00048 contra un Postgres real (PGlite, WASM).
//
// Por que existe: la 00046 se aplico "correctamente" en produccion y aun asi
// estaba rota. PL/pgSQL NO parsea el SQL del cuerpo de la funcion hasta la
// primera ejecucion, asi que un `SET r.columna = ...` invalido pasa el
// CREATE FUNCTION sin fallar y solo revienta (42703) cuando un usuario real
// completa el formulario. Este script reproduce ese escenario exacto.
//
// Que demuestra, en orden:
//   1. Que la 00046 (el bug) falla AL EJECUTARSE, no al crearse.
//   2. Que la 00048 lo arregla y escribe de verdad en la tabla.
//   3. Que el UPDATE es idempotente (la segunda llamada no duplica ni falla).
//   4. Que la verificacion de la migracion atrapa el bug si vuelve a colarse.
//
// Uso: node scripts/_test_mark_empowerlink.mjs
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// PGlite inicializa WASM de forma asincrona: si algo revienta ahi, el error
// escapa como 'unhandledRejection' y Node imprime un muro de stack minificado
// que no dice nada. Esto lo convierte en un mensaje util.
const die = (e) => {
  console.error("\n[ERROR FATAL]", (e && (e.message || e)) ?? e);
  if (e && e.cause) console.error("  causa:", e.cause.message || e.cause);
  process.exit(2);
};
process.on("unhandledRejection", die);
process.on("uncaughtException", die);

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, MIGRATIONS), "utf8");

// ---------------------------------------------------------------- schema base
// Solo las columnas que tocan al RPC y a la tabla recruits. Replica lo
// relevante de 00004 + 00021 + 00044 sin montar el CRM entero.
const BOOTSTRAP = `
  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    phone_model text NOT NULL,
    empowerlink_registration_status text NOT NULL DEFAULT 'not_requested',
    empowerlink_registration_org text,
    empowerlink_registration_error text,
    empowerlink_email_sent_at timestamptz,
    empowerlink_account_created_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );
`;

const results = [];
function record(name, pass, detail = "") {
  results.push({ name, pass });
  console.log(`  [${pass ? "OK   " : "FALLO"}] ${name}${detail ? ` -> ${detail}` : ""}`);
}

// La firma del bug. En produccion Supabase la devuelve con los tres campos:
//   code 42703
//   hint  SET target columns cannot be qualified with the relation name
//   message  column "r" of relation "recruits" does not exist
// PGlite solo expone el `message`, asi que el match va por ahi. Se aceptan
// las tres formas para que el test siga valiendo en cualquier motor.
const BUG_42703 = /42703|qualified with the relation name|column "r" of relation/;
const isBug = (e) => !!e && BUG_42703.test(e.message || String(e));

// Instala una funcion a partir del cuerpo extraido del SQL de una migracion.
//
// OJO con el tag del dollar-quoting: se usa $func$ y NO $$ que es el de los
// archivos. No es un capricho: el splitter de sentencias de PGlite se rompe con
// $$ en este caso y devuelve "syntax error at or near $". Postgres de verdad
// acepta ambos, asi que la migracion no se toca; solo cambia el arnes.
async function install(db, body) {
  await db.exec(`
    CREATE OR REPLACE FUNCTION public.mark_empowerlink_account_created(
      p_id uuid, p_email_sent boolean DEFAULT false)
    RETURNS TABLE (account_created_at timestamptz, email_sent_at timestamptz)
    LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
    AS $func$${body}$func$;
  `);
}

// Extrae el cuerpo $$...$$ de la funcion pedida dentro del SQL de la migracion.
function functionBody(sql, signature) {
  const start = sql.indexOf(`FUNCTION public.${signature}`);
  if (start === -1) throw new Error(`no se encontro ${signature}`);
  const from = sql.indexOf("AS $$", start) + "AS $$".length;
  const to = sql.indexOf("$$;", from);
  return sql.slice(from, to);
}

const db = await PGlite.create().catch((e) => {
  console.error("No se pudo arrancar PGlite:", e && e.message);
  process.exit(2);
});
await db.exec(BOOTSTRAP).catch((e) => {
  console.error("Fallo el schema base:", e && e.message);
  process.exit(2);
});

const buggyBody = functionBody(
  read("20240101000046_user_driven_empowerlink.sql"),
  "mark_empowerlink_account_created"
);
const fixedSql = read("20240101000048_fix_mark_empowerlink_account_created.sql");
const fixedBody = functionBody(fixedSql, "mark_empowerlink_account_created");

// ------------------------------------------------ 1. replicar el bug de 00046
console.log("\n=== 1. La 00046 crea la funcion SIN QUEJARSE (el bug pasa el deploy) ===");
await install(db, buggyBody);

const rowId = (await db.query(
  `INSERT INTO public.recruits (full_name, phone_model, empowerlink_registration_status)
   VALUES ('prueba','unknown','awaiting_user_form') RETURNING id`
)).rows[0].id;

let createErr = null;
try {
  await db.query(`SELECT account_created_at FROM public.mark_empowerlink_account_created($1, true)`, [rowId]);
} catch (e) { createErr = e; }
record(
  "la 00046 revienta SOLO al ejecutarse (42703)",
  isBug(createErr),
  createErr ? createErr.message.split("\n")[0] : "no fallo: el bug no se reproduce"
);

// ------------------------------------------------------- 2. la 00048 lo arregla
console.log("\n=== 2. La 00048 corrige el UPDATE ===");
await install(db, fixedBody);

let call1 = null, call1Err = null;
try {
  call1 = await db.query(
    `SELECT account_created_at, email_sent_at
       FROM public.mark_empowerlink_account_created($1, true)`, [rowId]
  );
} catch (e) { call1Err = e; }
record("el RPC ya no da error", !call1Err, call1Err ? call1Err.message.split("\n")[0] : "");
record("devuelve account_created_at", !!call1?.rows?.[0]?.account_created_at);

const s = (await db.query(
  `SELECT empowerlink_account_created_at, empowerlink_email_sent_at, empowerlink_registration_status
     FROM public.recruits WHERE id = $1`, [rowId]
)).rows[0];
record("la tabla tiene empowerlink_account_created_at", !!s.empowerlink_account_created_at);
record("la tabla tiene empowerlink_email_sent_at (p_email_sent=true)", !!s.empowerlink_email_sent_at);
record("el estado paso a 'created'", s.empowerlink_registration_status === "created", s.empowerlink_registration_status);

// ---------------------------------------------------------------- 3. idempotencia
console.log("\n=== 3. Idempotencia: la segunda llamada no falla ni reescribe ===");
let call2Err = null;
try {
  await db.query(`SELECT account_created_at FROM public.mark_empowerlink_account_created($1, true)`, [rowId]);
} catch (e) { call2Err = e; }
record("la segunda llamada no falla", !call2Err, call2Err ? call2Err.message.split("\n")[0] : "");

const after = (await db.query(
  `SELECT empowerlink_account_created_at FROM public.recruits WHERE id = $1`, [rowId]
)).rows[0].empowerlink_account_created_at;
record("no reescribio la fecha (mismo timestamp)", String(s.empowerlink_account_created_at) === String(after));

// ---------------------------- 4. la verificacion que trae la migracion 00048
console.log("\n=== 4. El bloque de verificacion que incluye la migracion ===");
// Se ejecuta el DO $$ ... $$ final del archivo tal cual, que es exactamente lo
// que corre `supabase db push`. Si el UPDATE volviera a estar roto, aborta.
const doBlocks = [...fixedSql.matchAll(/DO \$\$[\s\S]*?\$\$;/g)].map((m) => m[0]);
record("la migracion incluye verificacion", doBlocks.length > 0, `${doBlocks.length} bloque(s)`);

async function runVerification() {
  for (const block of doBlocks) await db.exec(block);
}

let verifyErr = null;
try { await runVerification(); } catch (e) { verifyErr = e; }
record("la verificacion PASA con la funcion corregida", !verifyErr, verifyErr ? verifyErr.message.split("\n")[0] : "");

// Limpieza que hace el propio bloque (comprobamos que no deja filas).
const leftovers = await db.query(
  `SELECT count(*)::int AS n FROM public.recruits WHERE full_name = '__smoke_test_mark_empowerlink__'`
);
record("la verificacion no deja filas de prueba", leftovers.rows[0].n === 0, `${leftovers.rows[0].n} restantes`);

// Prueba negativa: reintroducir el bug debe hacer FALLAR la verificacion.
// Esto es lo que convierte la migracion en una red de seguridad real.
console.log("\n=== 5. Prueba negativa: la verificacion detiene el bug ===");
await install(db, buggyBody);
let guardErr = null;
try { await runVerification(); } catch (e) { guardErr = e; }
record(
  "la verificacion DETIENE el bug si vuelve a colarse",
  isBug(guardErr),
  guardErr ? "abortada con 42703, como debe" : "NO la detecto: la migracion no protege"
);

const failed = results.filter((r) => !r.pass);
console.log(`\nRESULTADO: ${failed.length === 0 ? "TODO CORRECTO" : `${failed.length} comprobacion(es) fallan`}`);

// Ver la nota de teardown en _test_migration_file.mjs: sin este close, libuv
// aborta en Windows al morir el proceso (no afecta a los resultados).
await db.close().catch(() => {});
process.exit(failed.length === 0 ? 0 : 1);