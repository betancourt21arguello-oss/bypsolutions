import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const migrationPath = new URL(
  "../supabase/migrations/20261029000001_minute_account_found.sql",
  import.meta.url
);
const sql = fs.readFileSync(migrationPath, "utf8");

const db = await PGlite.create();
await db.exec(`
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;

  CREATE TABLE public."formulario-aitrainer" (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text,
    nombre text
  );
  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text,
    id_number text
  );
  CREATE TABLE public.recruits_sinaprobar (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text,
    id_number text
  );
  CREATE TABLE public.minute_scrapper (
    id bigserial PRIMARY KEY,
    user_email text NOT NULL
  );
  CREATE TABLE public.minute_qa_sessions (
    id bigserial PRIMARY KEY,
    user_email text NOT NULL
  );
  CREATE TABLE public.minute_qa_videos (
    id bigserial PRIMARY KEY,
    user_email text NOT NULL
  );
  CREATE TABLE public.minute_qa_accounts (
    id bigserial PRIMARY KEY,
    email text NOT NULL
  );

  INSERT INTO public."formulario-aitrainer" (email) VALUES ('known@example.com');
  INSERT INTO public.recruits (email) VALUES ('known@example.com');
  INSERT INTO public.recruits (id, email) VALUES ('00000000-0000-0000-0000-000000000001', 'otro@example.com');
  INSERT INTO public.minute_scrapper (user_email) VALUES ('known@example.com');
`);

let failed = false;

try {
  await db.exec(sql);
  console.log("[OK] migración aplicada");
} catch (e) {
  failed = true;
  console.log("[FALLO] migración:", e.message);
}

try {
  await db.exec(sql);
  console.log("[OK] migración idempotente");
} catch (e) {
  failed = true;
  console.log("[FALLO] segunda aplicación:", e.message);
}

const found = await db.query(
  `SELECT * FROM public.check_minute_email('  Known@Example.com  ')`
);
if (found.rows[0]?.found === true && String(found.rows[0]?.source).includes("scrapper")) {
  console.log("[OK] correo conocido detectado:", found.rows[0]);
} else {
  failed = true;
  console.log("[FALLO] correo conocido:", found.rows);
}

const unknown = await db.query(
  `SELECT * FROM public.check_minute_email('nadie@example.com')`
);
if (unknown.rows[0]?.found === false && unknown.rows[0]?.source === "none") {
  console.log("[OK] correo desconocido no detectado");
} else {
  failed = true;
  console.log("[FALLO] correo desconocido:", unknown.rows);
}

const byId = await db.query(
  `SELECT * FROM public.check_minute_email('known@example.com', '00000000-0000-0000-0000-000000000001')`
);
const other = await db.query(
  `SELECT minute_account_found, minute_account_source FROM public.recruits WHERE id = '00000000-0000-0000-0000-000000000001'`
);
if (byId.rows[0]?.found === true && other.rows[0]?.minute_account_found === true) {
  console.log("[OK] persistencia por recruit_id");
} else {
  failed = true;
  console.log("[FALLO] persistencia por recruit_id:", other.rows);
}

const lead = await db.query(
  `SELECT minute_account_found, minute_account_source FROM public."formulario-aitrainer" WHERE email = 'known@example.com'`
);
if (lead.rows[0]?.minute_account_found === true) {
  console.log("[OK] lead actualizado");
} else {
  failed = true;
  console.log("[FALLO] lead:", lead.rows);
}

const recruit = await db.query(
  `SELECT minute_account_found FROM public.recruits WHERE email = 'known@example.com'`
);
if (recruit.rows[0]?.minute_account_found === true) {
  console.log("[OK] recruit actualizado");
} else {
  failed = true;
  console.log("[FALLO] recruit:", recruit.rows);
}

const cached = await db.query(
  `SELECT found, source FROM public.minute_email_checks WHERE email = 'known@example.com'`
);
if (cached.rows[0]?.found === true && cached.rows[0]?.source === "scrapper") {
  console.log("[OK] caché escrito");
} else {
  failed = true;
  console.log("[FALLO] caché:", cached.rows);
}

await db.close();
process.exit(failed ? 1 : 0);
