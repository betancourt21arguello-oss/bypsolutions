// Verifica la migracion 00058 del contrato de comodato (PGlite).
//
// Por que existe, y por que comprueba lo que comprueba:
//
// El RPC `sign_headmount_contract` corre como `anon` y es SECURITY DEFINER, o
// sea que escribe en una tabla a la que `anon` no tiene acceso directo. Esa es
// exactamente la combinacion donde un error de permisos pasa desapercibido:
// el SQL es correcto, el RPC responde 200, y en produccion cualquiera firma el
// contrato del vecino.
//
// Asi que el test NO se limita a que la migracion aplique. Reproduce el estado
// de permisos de una Supabase real (GRANT blanket + ALTER DEFAULT PRIVILEGES,
// que es lo que hace que `anon` pueda llamar a TODAS las funciones nuevas por
// el rol PUBLIC) y despues intenta lo que no debe poder hacer:
//
//   - firmar con una cedula que NO es la del recruit        -> rechaza
//   - firmar con un recruit_id inventado                     -> rechaza
//   - firmar sin ruta de firma                              -> rechaza
//   - INSERT directo en la tabla como `anon`                 -> revocado
//   - SELECT directo en la tabla como `anon`                 -> revocado
//   - listar los contratos de todos como `anon`             -> revocado
//   - firmar con la cedula correcta                         -> acepta
//   - reintentar (caida de red) no crea una fila nueva      -> una sola fila
//   - el reintento NO mueve la hora de la firma             -> congelada
//
// Uso: node scripts/_test_migration_headmount.mjs
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const MIGRATION = "supabase/migrations/20240101000058_headmount_contracts.sql";
const sql = fs.readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

const db = await PGlite.create();

// `recruits` y `auth.users` ya existen en produccion (migraciones 00004-00006);
// se declaran aqui para que el test sea autonomo.
await db.exec(`
  CREATE TABLE IF NOT EXISTS public.recruits (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name   text NOT NULL,
    phone_model text NOT NULL DEFAULT 'unknown',
    email       text,
    id_number   text
  );

  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY DEFAULT gen_random_uuid());
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
    LANGUAGE sql STABLE AS 'SELECT id FROM auth.users LIMIT 1';

  -- El bucket lo crea la migracion con un INSERT en storage.buckets. En PGlite
  -- no existe el esquema de Storage de Supabase, asi que se declara lo minimo
  -- para que ese INSERT resuelva.
  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY,
    name text,
    public boolean DEFAULT false
  );
  CREATE TABLE IF NOT EXISTS storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text,
    name text
  );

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
// Esto es lo que hacia que la 00049 pasara en falso: Supabase no deja las
// funciones con el permiso por defecto de Postgres (solo PUBLIC), trae un
// GRANT blanket y un ALTER DEFAULT PRIVILEGES, de modo que `anon` recibe
// EXECUTE DIRECTO sobre toda funcion nueva del schema public. Con solo un
// `REVOKE FROM PUBLIC` el rol `anon` conservaba el permiso. Se replica aqui
// en un `exec` aparte, porque los roles tienen que existir ANTES del GRANT.
await db.exec(`
  GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;
`);

await db.exec(sql);

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

// Llama a un RPC y devuelve su jsonb DESEMPAQUETADO.
//
// PGlite (igual que PostgREST) no devuelve el objeto del RPC como la fila: lo
// mete en una columna con el nombre de la funcion. `rows[0].ok` es `undefined`
// y el test pasa o falla por la razon equivocada. Por eso se desenvuelve aqui
// una sola vez.
const rpc = async (fn, args = []) => {
  const fila = (await db.query(`SELECT ${fn} AS resultado`, args)).rows[0];
  return fila?.resultado ?? null;
};

/**
 * Ejecuta algo con el rol `anon`.
 *
 * `SET LOCAL` solo vale DENTRO de una transaccion: fuera de ella se descarta al
 * terminar la sentencia, y el "test de permisos" se ejecutaba en realidad como
 * superusuario (que no pasa por RLS). Por eso va envuelto en BEGIN/COMMIT
 * explicitos: sin transaccion, estas comprobaciones no comprueban nada.
 */
const comoAnon = async (sql, args = []) => {
  await db.exec("BEGIN");
  try {
    await db.exec("SET LOCAL ROLE anon");
    const r = await db.query(sql, args);
    await db.exec("COMMIT");
    return { ok: true, rows: r.rows };
  } catch (e) {
    try {
      await db.exec("ROLLBACK");
    } catch {
      /* la transaccion ya estaba abortada */
    }
    return { ok: false, error: String(e.message) };
  }
};

const CEDULA = "30995611";
const [recruit] = (
  await db.query(
    `INSERT INTO public.recruits (full_name, id_number) VALUES ($1, $2) RETURNING id`,
    ["Maria Rodriguez", `V-${CEDULA}`]
  )
).rows;
const recruitId = recruit.id;

// --- 1. El camino bueno ---------------------------------------------------
const firmaPath = `headmount_contracts/${recruitId}/firma-abc123.png`;
const ok1 = await rpc("public.sign_headmount_contract($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [
  recruitId, "V-30995611", firmaPath, "headmount_contracts/x/contrato.pdf",
  "comodato-headmount-v1", "abc123sha", "Maria Rodriguez", "maria@mail.com", "10.0.0.1", "UA",
]);
ok("firma con la cedula correcta", ok1?.ok === true, JSON.stringify(ok1));

const fila = (
  await db.query(`SELECT * FROM public.recruit_headmount_contracts WHERE recruit_id = $1`, [recruitId])
).rows[0];
ok("la fila guarda la ruta de la firma", fila.signature_path === firmaPath, String(fila.signature_path));
ok("la fila guarda la ruta del PDF", fila.pdf_path === "headmount_contracts/x/contrato.pdf");
ok("guarda la version del documento", fila.document_version === "comodato-headmount-v1");
ok("guarda el hash del texto", fila.document_sha256 === "abc123sha");
ok("guarda IP y user agent", fila.ip_address === "10.0.0.1" && fila.user_agent === "UA");
ok("el trigger deja la fila bloqueada", fila.locked === true);
ok("el trigger pone locked_at", Boolean(fila.locked_at));
ok("signed_at quedo escrito", Boolean(fila.signed_at));

// PGlite devuelve los timestamptz como `Date`. Se comparan por valor porque
// comparar dos objetos Date con `===` siempre da false, y el test "el reintento
// no mueve la hora" pasaria sin comprobar nada.
const primeraHora = new Date(fila.signed_at).getTime();
ok("la hora de la firma es utilizable", Number.isFinite(primeraHora), String(primeraHora));

// --- 2. Lo que NO debe poder pasar ---------------------------------------
// Cedula de otra persona. Es el agujero que cierra la comparacion por digitos:
// conocer el UUID del vecino no alcanza sin su cedula.
const r2 = await rpc("public.sign_headmount_contract($1, $2, $3)", [
  recruitId, "V-11111111", "headmount_contracts/ajeno/firma.png",
]);
ok("rechaza una cedula que no es la del recruit", r2?.ok === false && r2.reason === "id_mismatch", JSON.stringify(r2));

// Cedula vacia o de solo letras.
const r2b = await rpc("public.sign_headmount_contract($1, $2, $3)", [recruitId, "V-", "f.png"]);
ok("rechaza una cedula sin digitos", r2b?.ok === false && r2b.reason === "invalid_id", JSON.stringify(r2b));

// Recruit_id que no existe.
const r3 = await rpc("public.sign_headmount_contract($1, $2, $3)", [
  "00000000-0000-0000-0000-000000000000", "V-30995611", "f.png",
]);
ok("rechaza un recruit_id inexistente", r3?.ok === false && r3.reason === "id_mismatch", JSON.stringify(r3));

// Sin firma no hay contrato firmado.
const r4 = await rpc("public.sign_headmount_contract($1, $2, $3)", [recruitId, "V-30995611", "   "]);
ok("rechaza firmar sin ruta de firma", r4?.ok === false && r4.reason === "missing_signature", JSON.stringify(r4));

// --- 3. Los permisos reales de `anon` -------------------------------------
const insDirecto = await comoAnon(
  `INSERT INTO public.recruit_headmount_contracts (recruit_id, signature_path) VALUES ($1, 'x')`,
  [recruitId]
);
ok("anon NO puede escribir en la tabla directamente", !insDirecto.ok, insDirecto.error || "");

const selDirecto = await comoAnon(`SELECT * FROM public.recruit_headmount_contracts`);
ok("anon NO puede leer la tabla directamente", !selDirecto.ok, selDirecto.error || "");

const updDirecto = await comoAnon(
  `UPDATE public.recruit_headmount_contracts SET signature_path = NULL`
);
ok("anon NO puede hacer UPDATE en la tabla", !updDirecto.ok, updDirecto.error || "");

const listaAnon = await comoAnon(`SELECT * FROM public.list_headmount_contracts(true)`);
ok("anon NO puede listar los contratos de todos", !listaAnon.ok, listaAnon.error || "");

const getAjeno = await comoAnon(`SELECT public.get_headmount_contract($1, $2) AS r`, [recruitId, "V-11111111"]);
ok("get_headmount_contract no lee el contrato de otro",
  getAjeno.ok && getAjeno.rows[0]?.r?.ok === false && getAjeno.rows[0].r.reason === "not_found",
  JSON.stringify(getAjeno.rows?.[0]?.r ?? getAjeno.error));

// El camino bueno SI tiene que funcionar como anon: si el REVOKE se pasara de
// larga, este es el test que lo detectaria al reves.
const firmaAjena = await comoAnon(`SELECT public.sign_headmount_contract($1, $2, $3) AS r`, [
  recruitId, "V-11111111", "headmount_contracts/ajeno/firma.png",
]);
ok("anon puede llamar al RPC (y el RPC lo rechaza por cedula)",
  firmaAjena.ok && firmaAjena.rows[0]?.r?.ok === false,
  firmaAjena.error || JSON.stringify(firmaAjena.rows?.[0]?.r));

// --- 4. Idempotencia: el reintento por red -------------------------------
// Es lo que pasa si el proxy se cae entre el OK del Storage y el del RPC, que
// es el fallo real medido en produccion (ver supabaseClient.ts).
const antes = (
  await db.query(`SELECT count(*)::int AS n FROM public.recruit_headmount_contracts`)
).rows[0].n;
const r5 = await rpc("public.sign_headmount_contract($1, $2, $3, $4, $5, $6)", [
  recruitId, "V-30995611", firmaPath, null, "comodato-headmount-v1", "abc123sha",
]);
const despues = (
  await db.query(`SELECT count(*)::int AS n FROM public.recruit_headmount_contracts`)
).rows[0].n;
ok("el RPC responde ok al reintentar", r5?.ok === true, JSON.stringify(r5));
ok("el reintento NO crea una fila nueva", antes === despues && despues === 1, `${antes} -> ${despues}`);

const fila2 = (
  await db.query(`SELECT * FROM public.recruit_headmount_contracts WHERE recruit_id = $1`, [recruitId])
).rows[0];
ok("el reintento NO mueve la hora de la firma",
  new Date(fila2.signed_at).getTime() === primeraHora,
  `${new Date(primeraHora).toISOString()} -> ${new Date(fila2.signed_at).toISOString()}`);
ok("el reintento con pdf NULL conserva el PDF anterior",
  fila2.pdf_path === "headmount_contracts/x/contrato.pdf", String(fila2.pdf_path));

// --- 5. La cedula se compara por digitos ---------------------------------
// En produccion la misma cedula esta escrita de cinco maneras distintas
// (migracion 00054). Si aqui se comparara como texto, el candidato que mando
// "30995611" sin prefijo no podria firmar su propio contrato.
ok("la cedula se guardo tal cual la mando el candidato", fila2.id_number === "V-30995611", String(fila2.id_number));
const r6 = await rpc("public.sign_headmount_contract($1, $2, $3)", [
  recruitId, "30995611", firmaPath,
]);
ok("firma aunque la cedula venga sin prefijo", r6?.ok === true, JSON.stringify(r6));

// Y al reves: la fila tiene "V-30995611" y el candidato manda solo digitos con
// ceros de sobra. El recorte de ceros a la izquierda es lo que evita que dos
// personas distintas con el mismo numero pura y casualidad se confundan.
const r7 = await rpc("public.sign_headmount_contract($1, $2, $3)", [
  recruitId, "V-030995611", firmaPath,
]);
ok("firma aunque la cedula venga con ceros de sobra", r7?.ok === true, JSON.stringify(r7));

// --- 6. Limpieza ---------------------------------------------------------
// El borrado del recruit tiene que llevarse el contrato: si no, queda una fila
// huerfana con la firma de alguien que ya no existe.
await db.query(`DELETE FROM public.recruits WHERE id = $1`, [recruitId]);
const huerfanas = (
  await db.query(`SELECT count(*)::int AS n FROM public.recruit_headmount_contracts`)
).rows[0].n;
ok("borrar el recruit borra su contrato (ON DELETE CASCADE)", huerfanas === 0, `${huerfanas} filas`);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
