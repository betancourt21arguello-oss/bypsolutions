/**
 * Vinculo quiz<->apply en runtime (migracion 20261213000001):
 *  - sync_formulario_aitrainer_on_recruits VINCULA (recruit_id) en vez de
 *    BORRAR la fila del quiz, matcheando por whatsapp (ultimos 7 digitos,
 *    formato agnostico), email e id_number.
 *  - El backfill liga las filas que ya existian.
 *  - El update no pisa un recruit_id ya puesto.
 *  - Aprobar un referido (copia sinaprobar -> recruits) dispara el vinculo.
 */
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const sql = fs.readFileSync(
  new URL("../supabase/migrations/20261213000001_onboarding_vinculo_quiz_apply.sql", import.meta.url),
  "utf8"
);

const supervisorUid = "11111111-1111-1111-1111-111111111111";
const recruitWa = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";   // match por whatsapp
const recruitMail = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"; // match por email
const recruitId = "cccccccc-cccc-cccc-cccc-cccccccccccc";   // match por cedula
const recruitCopy = "dddddddd-dddd-dddd-dddd-dddddddddddd";  // copia desde sinaprobar

let failed = false;
const check = (condition, label, extra = "") => {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${extra ? ` :: ${extra}` : ""}`);
  if (!condition) failed = true;
};

const db = await PGlite.create();
try {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;

    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '${supervisorUid}'::uuid $$;

    CREATE TABLE public.recruiters (id uuid PRIMARY KEY, role text NOT NULL);

    CREATE TABLE public.recruits (
      id uuid PRIMARY KEY,
      full_name text,
      email text,
      id_number text,
      whatsapp text
    );

    CREATE TABLE public.recruits_sinaprobar (
      id uuid PRIMARY KEY,
      full_name text,
      email text,
      id_number text,
      whatsapp text,
      recruiter_id uuid
    );

    CREATE TABLE public."formulario-aitrainer" (
      id bigserial PRIMARY KEY,
      nombre text,
      whatsapp text,
      email text,
      id_number text,
      recruit_id uuid,
      disqualified boolean DEFAULT false
    );

    CREATE TABLE public.equipo_empowerlink (
      nombre text NOT NULL,
      id uuid,
      flag text,
      participante_id text,
      suppervisot_id uuid,
      origen text,
      inactivados boolean DEFAULT false,
      motivo_inactivacion text,
      tiene_headmount boolean DEFAULT false
    );

    CREATE TABLE public.recruit_headmount_contracts (
      recruit_id uuid PRIMARY KEY,
      signed_at timestamptz
    );

    CREATE TABLE public.recruit_headmount_decision (
      recruit_id uuid PRIMARY KEY,
      decision text NOT NULL,
      shipping_mode text,
      decided_by uuid,
      decided_at timestamptz,
      created_at timestamptz DEFAULT now(),
      updated_at timestamptz DEFAULT now()
    );

    INSERT INTO public.recruiters (id, role) VALUES ('${supervisorUid}', 'supervisor');

    -- Datos PREVIOS a la migracion: el backfill tiene que ligarlos.
    INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp)
    VALUES ('${recruitWa}', 'Wally WhatsApp', 'wally@otro.com', 'V-11111111', '04121234567');

    INSERT INTO public."formulario-aitrainer" (nombre, whatsapp, email, id_number)
    VALUES ('Wally Quiz', '+58 412-123-4567', 'wally@quiz.com', 'V-99999999');
  `);

  // ---------------------------------------------------------------- BACKFILL
  await db.exec(sql);

  let row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Wally Quiz'`)).rows[0];
  check(row?.recruit_id === recruitWa, "backfill liga por whatsapp aunque el formato cambie", JSON.stringify(row));

  // ---------------------------------------------------------------- TRIGGER
  // Los triggers que existen en produccion sobre recruits (INSERT y UPDATE).
  await db.exec(`
    CREATE TRIGGER trg_sync_formulario_aitrainer_recruits_ins
      AFTER INSERT ON public.recruits
      FOR EACH ROW EXECUTE FUNCTION public.sync_formulario_aitrainer_on_recruits();
    CREATE TRIGGER trg_sync_formulario_aitrainer_recruits_upd
      AFTER UPDATE ON public.recruits
      FOR EACH ROW EXECUTE FUNCTION public.sync_formulario_aitrainer_on_recruits();
  `);

  // 1. Flujo real: la persona hizo el PRIMERO el quiz y DESPUES aplico.
  //    El insert del recruit tiene que ligar la fila del quiz por email.
  await db.query(
    `INSERT INTO public."formulario-aitrainer" (nombre, whatsapp, email, id_number)
     VALUES ('Mail Quiz', '04149998877', 'Mail@Apply.com', 'V-88888888')`
  );
  await db.query(
    `INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp)
     VALUES ($1, 'Mail Match', ' mail@apply.com ', 'V-22222222', '04147654321')`,
    [recruitMail]
  );
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Mail Quiz'`)).rows[0];
  check(row?.recruit_id === recruitMail, "match por email (minuscules/trim) liga al insertar el recruit", JSON.stringify(row));

  // 2. Match por cedula aunque cambien whatsapp y email.
  await db.query(
    `INSERT INTO public."formulario-aitrainer" (nombre, whatsapp, email, id_number)
     VALUES ('Cedy Quiz', '+58 0424-111-2233', 'cedy@otro.com', 'V-33333333')`
  );
  await db.query(
    `INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp)
     VALUES ($1, 'Cedy Cedula', 'cedy@apply.com', 'V-33333333', '04241112233')`,
    [recruitId]
  );
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Cedy Quiz'`)).rows[0];
  check(row?.recruit_id === recruitId, "match por id_number liga aunque whatsapp/email difieran", JSON.stringify(row));

  // 3. Sin match: la fila queda en el Pool (recruit_id NULL) y NO se borra.
  await db.query(
    `INSERT INTO public."formulario-aitrainer" (nombre, whatsapp, email, id_number)
     VALUES ('Suelto Quiz', '04129998877', 'suelto@quiz.com', 'V-77777777')`
  );
  const totalQuiz = (await db.query(`SELECT count(*)::int AS n FROM public."formulario-aitrainer"`)).rows[0].n;
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Suelto Quiz'`)).rows[0];
  check(totalQuiz === 4, "el trigger NO borra filas del quiz (los datos se conservan)", `filas=${totalQuiz}`);
  check(row?.recruit_id === null, "un lead sin match sigue disponible en el Pool");

  // 4. UPDATE posterior del recruit tambien liga (ej. le llega el email).
  const tardio = "ffffffff-ffff-ffff-ffff-ffffffffffff";
  await db.query(
    `INSERT INTO public."formulario-aitrainer" (nombre, whatsapp, email, id_number)
     VALUES ('Tardio Quiz', '04125556677', 'tardio@apply.com', '')`
  );
  await db.query(
    `INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp)
     VALUES ($1, 'Tardi Persona', NULL, NULL, '04120001122')`,
    [tardio]
  );
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Tardio Quiz'`)).rows[0];
  check(row?.recruit_id === null, "mientras el recruit no tenga dato que matchee, el lead queda en el Pool");
  await db.query(`UPDATE public.recruits SET email = 'tardio@apply.com' WHERE id = $1`, [tardio]);
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Tardio Quiz'`)).rows[0];
  check(row?.recruit_id === tardio, "el UPDATE del recruit tambien liga (le llego el email)", JSON.stringify(row));

  // 5. Un recruit nuevo con el mismo email NO pisa un vinculo existente.
  const otro = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee";
  await db.query(
    `INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp)
     VALUES ($1, 'Impostor', 'mail@apply.com', 'V-00000000', '04140000000')`,
    [otro]
  );
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Mail Quiz'`)).rows[0];
  check(row?.recruit_id === recruitMail, "el recruit_id ya puesto no se pisa", JSON.stringify(row));

  // 6. Aprobar un referido: la copia sinaprobar -> recruits dispara el vinculo.
  await db.query(
    `INSERT INTO public.recruits_sinaprobar (id, full_name, email, id_number, whatsapp, recruiter_id)
     VALUES ($1, 'Pendi Pendet', 'pendi@apply.com', 'V-55555555', '04127778899', $2)`,
    [recruitCopy, supervisorUid]
  );
  await db.query(
    `INSERT INTO public."formulario-aitrainer" (nombre, whatsapp, email, id_number)
     VALUES ('Pendi Quiz', '+58 0412-777-8899', 'pendi@apply.com', 'V-55555555')`
  );
  await db.query(
    `INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp)
     SELECT id, full_name, email, id_number, whatsapp
       FROM public.recruits_sinaprobar WHERE id = $1`,
    [recruitCopy]
  );
  row = (await db.query(`SELECT recruit_id FROM public."formulario-aitrainer" WHERE nombre = 'Pendi Quiz'`)).rows[0];
  check(row?.recruit_id === recruitCopy, "aprobar el referido (copia a recruits) liga el quiz", JSON.stringify(row));
} catch (e) {
  failed = true;
  console.error("ERROR:", e);
} finally {
  await db.close();
}

console.log(failed ? "\nFALLARON PRUEBAS" : "\nTODO OK");
process.exit(failed ? 1 : 0);
