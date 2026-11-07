import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// Aplica la migracion completa y reproduce el fallo real de aprobacion:
// una fila de recruits_sinaprobar sin phone_model y con full_name NULL
// (create_recruit_initial las crea asi hasta que el candidato completa datos).
const sql = fs.readFileSync(
  new URL("../supabase/migrations/20261103000001_fix_aprobar_referido.sql", import.meta.url),
  "utf8"
);

const db = await PGlite.create();
await db.exec(`
  CREATE SCHEMA IF NOT EXISTS public;
  CREATE TABLE public.recruiters (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    alias text UNIQUE
  );
  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    phone_model text NOT NULL,
    status text NOT NULL DEFAULT 'new',
    recruiter_id uuid REFERENCES public.recruiters(id),
    id_number text,
    whatsapp text,
    email text,
    referred_by text,
    refer_id text,
    origen text DEFAULT 'apply',
    empowerlink_registration_status text NOT NULL DEFAULT 'not_requested',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT recruits_id_number_unique UNIQUE (id_number)
  );
  CREATE TABLE public.recruits_sinaprobar (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text,
    whatsapp text,
    email text,
    id_number text,
    refer_id uuid,
    referred_by text,
    reclutador text,
    created_at timestamptz DEFAULT now(),
    status text NOT NULL DEFAULT 'pending'
  );
  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
`);

let failed = false;
function check(cond, okMsg, failMsg) {
  if (cond) {
    console.log(`[OK] ${okMsg}`);
  } else {
    failed = true;
    console.log(`[FALLO] ${failMsg}`);
  }
}

try {
  await db.exec(sql);
  console.log("[OK] la migracion se aplica completa");
} catch (e) {
  failed = true;
  console.log("[FALLO] la migracion no aplica:", e.message);
}

const recruiter = await db.query(
  `INSERT INTO public.recruiters (alias) VALUES ('daniela') RETURNING id`
);
const recruiterId = recruiter.rows[0].id;

const pending = await db.query(
  `INSERT INTO public.recruits_sinaprobar
     (full_name, whatsapp, email, id_number, refer_id, referred_by, reclutador)
   VALUES ('Anarella Lopez', '+584244271543', 'anarella@example.com', 'V-12345678',
           gen_random_uuid(), 'Carly Planchez', 'daniela')
   RETURNING id`
);
const pendingId = pending.rows[0].id;

const approved = await db.query(`SELECT public.aprobar_referido($1) AS ok`, [pendingId]);
check(approved.rows[0].ok === true, "aprobar_referido devuelve true", "aprobar_referido devolvio false");

const recruit = await db.query(
  `SELECT * FROM public.recruits WHERE id = $1`,
  [pendingId]
);
check(recruit.rows.length === 1, "se creo la fila en recruits", "no se creo la fila en recruits");
if (recruit.rows.length === 1) {
  const r = recruit.rows[0];
  check(r.phone_model === "unknown", "phone_model quedo en 'unknown'", `phone_model = ${r.phone_model}`);
  check(r.full_name === "Anarella Lopez", "se copio el nombre", `full_name = ${r.full_name}`);
  check(r.recruiter_id === recruiterId, "se resolvio recruiter_id por alias", "recruiter_id no se resolvio");
  check(r.referred_by === "Carly Planchez", "se copio referred_by", "referred_by no se copio");
}

const sinaprobar = await db.query(
  `SELECT status FROM public.recruits_sinaprobar WHERE id = $1`,
  [pendingId]
);
check(sinaprobar.rows[0].status === "approved", "el pendiente quedo 'approved'", "el pendiente no se marco 'approved'");

// Segunda aprobacion del mismo id no puede duplicar.
const again = await db.query(`SELECT public.aprobar_referido($1) AS ok`, [pendingId]);
check(again.rows[0].ok === false, "reaprobar no hace nada (false)", "reaprobar devolvio true");

// Pendiente con full_name NULL y la misma cedula: debe fusionar con la fila existente.
const pendiente2 = await db.query(
  `INSERT INTO public.recruits_sinaprobar
     (full_name, whatsapp, email, id_number, refer_id, referred_by, reclutador)
   VALUES (NULL, '+584244271543', 'anarella@example.com', 'V-12345678', NULL, 'Otro Referidor', 'daniela')
   RETURNING id`
);
const approved2 = await db.query(
  `SELECT public.aprobar_referido($1) AS ok`,
  [pendiente2.rows[0].id]
);
check(approved2.rows[0].ok === true, "aprobar un duplicado devuelve true", "aprobar duplicado fallo");

const count = await db.query(`SELECT count(*)::int AS n FROM public.recruits`);
check(count.rows[0].n === 1, "el duplicado se fusiono (1 fila)", `quedaron ${count.rows[0].n} filas`);

const merged = await db.query(
  `SELECT full_name, phone_model, referred_by FROM public.recruits WHERE id_number = 'V-12345678'`
);
check(
  merged.rows[0].full_name === "Anarella Lopez",
  "full_name NULL no pisa el nombre existente",
  `full_name = ${merged.rows[0].full_name}`
);
check(
  merged.rows[0].referred_by === "Otro Referidor",
  "se actualizo referred_by en la fusion",
  `referred_by = ${merged.rows[0].referred_by}`
);

const reject = await db.query(
  `INSERT INTO public.recruits_sinaprobar (full_name, reclutador) VALUES ('Temp', 'daniela') RETURNING id`
);
const rejected = await db.query(`SELECT public.rechazar_referido($1) AS ok`, [reject.rows[0].id]);
check(rejected.rows[0].ok === true, "rechazar_referido devuelve true si borro", "rechazar_referido fallo");
const rejectMissing = await db.query(`SELECT public.rechazar_referido($1) AS ok`, [reject.rows[0].id]);
check(rejectMissing.rows[0].ok === false, "rechazar_referido devuelve false si no existe", "rechazar_referido devolvio true sin fila");

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");
await db.close().catch(() => {});
process.exit(failed ? 1 : 0);
