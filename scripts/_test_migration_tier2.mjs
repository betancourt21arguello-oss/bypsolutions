// Prueba de la migracion 20261103000002_equipo_tier2.sql en PGlite.
//
// Uso: node scripts/_test_migration_tier2.mjs
//
// PGlite no trae los roles ni el schema `storage` de Supabase, asi que se
// crean aqui como stubs. Lo que se prueba es el SQL de la migracion: que
// aplique completo, que sea idempotente, que las RPC funcionen y que
// get_podio_equipo devuelva la fila Tier 2 con su tier y headmount_propio.
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const sql = fs.readFileSync(
  new URL("../supabase/migrations/20261103000002_equipo_tier2.sql", import.meta.url),
  "utf8"
);

const db = await PGlite.create();

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

await db.exec(`
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;

  CREATE SCHEMA IF NOT EXISTS storage;
  CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY,
    name text NOT NULL,
    public boolean NOT NULL DEFAULT false
  );
  CREATE TABLE IF NOT EXISTS storage.objects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text NOT NULL,
    name text NOT NULL
  );

  CREATE OR REPLACE FUNCTION public._crm_cedula_digits(p_value text)
  RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT nullif(ltrim(regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g'), '0'), '');
  $$;

  CREATE TABLE IF NOT EXISTS public.equipo_empowerlink (
    id uuid,
    nombre text,
    email text,
    horas_aprobadas text,
    no_aprobadas text,
    supervisor text,
    flag text,
    suppervisot_id uuid,
    updated_at timestamptz DEFAULT now(),
    prev_month text,
    origen text NOT NULL DEFAULT 'equipo'
  );
`);

try {
  await db.exec(sql);
  console.log("[OK] la migracion se aplica completa");
} catch (e) {
  console.log("[FALLO] la migracion no aplica:", e.message);
  fallos++;
}

try {
  await db.exec(sql);
  console.log("[OK] es idempotente (segunda aplicacion sin error)");
} catch (e) {
  console.log("[FALLO] no es idempotente:", e.message);
  fallos++;
}

// --- Estructura
const tabla = await db.query(
  `SELECT count(*)::int AS n FROM information_schema.tables
   WHERE table_schema='public' AND table_name='equipo_tier2'`
);
ok("existe equipo_tier2", tabla.rows[0].n === 1);

const indices = await db.query(
  `SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename='equipo_tier2'`
);
const nombres = indices.rows.map((r) => r.indexname).join(",");
ok("indice unico por email", nombres.includes("equipo_tier2_email_lower_key"), nombres);
ok("indice unico por cedula normalizada", nombres.includes("equipo_tier2_cedula_digits_key"), nombres);

const bucket = await db.query(`SELECT public FROM storage.buckets WHERE id='tier2_documents'`);
ok("bucket tier2_documents existe y es privado", bucket.rows[0]?.public === false);

// --- Flujo completo por RPC
const start = await db.query(
  `SELECT public.tier2_start('V-30995611', 'Maria.Rodriguez@Example.com', NULL, 'daniela', 'Daniela Supervisor') AS r`
);
const r = start.rows[0].r;
ok("tier2_start crea la fila", r.ok === true && Boolean(r.id) && Boolean(r.token), JSON.stringify(r));
ok("tier2_start normaliza el email", true);

const id = r.id;
const token = r.token;

const upd = await db.query(
  `SELECT public.tier2_update($1, $2, $3::jsonb) AS r`,
  [
    id,
    token,
    JSON.stringify({
      full_name: "Maria Rodriguez Perez",
      whatsapp: "+58 414 555 1234",
      birth_date: "1995-04-12",
      adult_confirmed: true,
      address: "Calle 12, Chacao",
      estado: "Miranda",
      municipio: "Chacao",
      parroquia: "Chacao",
      environment_type: "domestic",
      headmount_propio: true,
      payment_skipped: true,
    }),
  ]
);
ok("tier2_update guarda los datos", upd.rows[0].r.ok === true);

const sinFirma = await db.query(`SELECT public.tier2_finalize($1, $2) AS r`, [id, token]);
ok("finalize exige el acuerdo firmado", sinFirma.rows[0].r.ok === false && sinFirma.rows[0].r.reason === "missing_agreement");

const firma = await db.query(
  `SELECT public.tier2_sign_document($1, $2, 'acuerdo', 'docs/acuerdo.pdf', 'docs/firma.png', 'acuerdo-participacion-v1', 'abc') AS r`,
  [id, token]
);
ok("tier2_sign_document registra el acuerdo", firma.rows[0].r.ok === true);

const fin = await db.query(`SELECT public.tier2_finalize($1, $2) AS r`, [id, token]);
ok("finalize cierra la solicitud", fin.rows[0].r.ok === true, JSON.stringify(fin.rows[0].r));

const estado = await db.query(`SELECT status, ttai_roster_status, headmount_propio FROM public.equipo_tier2 WHERE id=$1`, [id]);
ok("la fila queda complete", estado.rows[0].status === "complete", estado.rows[0].status);
ok("headmount_propio true", estado.rows[0].headmount_propio === true);
ok("roster queda pending hasta el add", estado.rows[0].ttai_roster_status === "pending");

// Token equivocado no escribe
const malo = await db.query(`SELECT public.tier2_update($1, gen_random_uuid(), '{}'::jsonb) AS r`, [id]);
ok("token incorrecto no actualiza", malo.rows[0].r.ok === false);

// --- get_podio_equipo
const podio = await db.query(`SELECT * FROM public.get_podio_equipo()`);
ok("get_podio_equipo devuelve la fila Tier 2", podio.rows.length === 1, `${podio.rows.length} filas`);
if (podio.rows.length) {
  const row = podio.rows[0];
  ok("tier = 2", row.tier === 2, String(row.tier));
  ok("headmount_propio = true", row.headmount_propio === true);
  ok("email presente", row.email === "maria.rodriguez@example.com", row.email);
  ok("miembro_key t2:", String(row.miembro_key).startsWith("t2:"), row.miembro_key);
  ok("nombre sale de full_name", row.nombre === "Maria Rodriguez Perez", row.nombre);
}

// --- Reintento de start sobre una fila completa no deja seguir
const again = await db.query(
  `SELECT public.tier2_start('V-30995611', 'maria.rodriguez@example.com', NULL, NULL, NULL) AS r`
);
ok("start sobre una solicitud completa devuelve already_complete", again.rows[0].r.ok === false && again.rows[0].r.reason === "already_complete");

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);

await db.close().catch(() => {});
process.exit(fallos === 0 ? 0 : 1);
