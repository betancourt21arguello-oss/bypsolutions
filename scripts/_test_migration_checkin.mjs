// Verifica la migracion 00059 (compromiso de reporte diario) en PGlite.
//
// QUE COMPRUEBA, Y POR QUE ESTAS COSAS
// ------------------------------------
// 1. La columna existe y arranca en NULL, no en `true`. Un default `true` seria
//    el error clasico de esto: dariamos por aceptado a todo el mundo, incluyendo a
//    los que todavia no han postulado.
// 2. El RPC guarda el `true` Y escribe la fecha. Son las dos mitades del valor:
//    el booleano dice que lo acepto, la fecha dice cuando. Si el timestamp se
//    queda en NULL con el booleano en true, la evidencia no sirve de nada.
// 3. El RPC NO lo acepta si el payload no trae la clave (un cliente viejo que no
//    la manda): tiene que quedar en `false`, no en `true`.
// 4. El estado de registro depende de los TRES consentimientos. Si el tercero
//    falta, la postulacion tiene que quedar en 'needs-review'.
//
// Se replica el estado de permisos de una Supabase real (GRANT blanket), por el
// mismo motivo que en `_test_migration_headmount.mjs`.
//
// Uso: node scripts/_test_migration_checkin.mjs
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// PGlite lanza errores con un stack enorme dentro de un bundle minificado, que en
// Windows termina como "NativeCommandError" y oculta el mensaje real. Envolver
// todo el cuerpo hace que se vea la causa, que es lo unico que sirve para
// arreglar algo.
process.on("uncaughtException", (e) => {
  console.error("ERROR REAL:", e?.message ?? e);
  console.error((e?.detail ?? "").toString().slice(0, 800));
  process.exit(1);
});

const MIGRATION = "supabase/migrations/20240101000059_daily_checkin_commitment.sql";
const sql = fs.readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

const db = await PGlite.create();

await db.exec(`
  CREATE TABLE IF NOT EXISTS public.recruits (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name               text NOT NULL,
    phone_model             text NOT NULL DEFAULT 'unknown',
    id_number               text,
    whatsapp                text,
    email                   text,
    birth_date              date,
    adult_confirmed         boolean NOT NULL DEFAULT false,
    address                 text,
    address_components      jsonb,
    lat                     numeric,
    lng                     numeric,
    estado                  text,
    municipio               text,
    parroquia               text,
    zoom_office             text,
    environment_type        text,
    business_name           text,
    referred_by             text,
    refer_id                text,
    recruiter_id            uuid,
    ip_address              text,
    user_agent              text,
    device_photo_url        text,
    signature_url           text,
    device_brand            text,
    detected_device_model   text,
    device_platform         text,
    device_detection_source text,
    device_verification     text,
    empowerlink_consent_at          timestamptz,
    empowerlink_consent_version    text,
    empowerlink_commitment_accepted boolean,
    empowerlink_registration_status text,
    empowerlink_registration_org    text,
    created_at              timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS public.recruiters (
    id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    alias text,
    "Sup_URL" text
  );

  DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated;
    END IF;
  END $$;

  GRANT USAGE ON SCHEMA public TO anon, authenticated;
  GRANT ALL ON public.recruits, public.recruiters TO anon, authenticated;
`);

// El estado de permisos de una Supabase REAL: GRANT blanket + default privileges.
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

const alta = async (p_data) => {
  const r = await db.query("SELECT public.submit_application($1::jsonb) AS id", [
    JSON.stringify(p_data),
  ]);
  return r.rows[0].id;
};
const fila = async (id) =>
  (await db.query(
    `SELECT daily_checkin_accepted AS acepto, daily_checkin_accepted_at AS cuando,
            empowerlink_registration_status AS estado
       FROM public.recruits WHERE id = $1`,
    [id]
  )).rows[0];

// --- 1. La columna arranca en NULL, no en true ------------------------------
const sinNada = await fila(await alta({ full_name: "Sin consentimientos" }));
ok(
  "sin marcar nada queda false/NULL (no se presume el consentimiento)",
  sinNada.acepto === false && sinNada.cuando === null,
  `acepto=${sinNada.acepto} cuando=${sinNada.cuando}`
);

// --- 2. Los tres consentimientos completos ---------------------------------
const completo = await fila(
  await alta({
    full_name: "Consentimiento completo",
    adult_confirmed: true,
    empowerlink_consent_accepted: true,
    empowerlink_commitment_accepted: true,
    daily_checkin_accepted: true,
  })
);
ok("con los tres marcados guarda true", completo.acepto === true, String(completo.acepto));
ok("y escribe la fecha del compromiso", completo.cuando !== null, String(completo.cuando));
ok(
  "los tres consentimientos dan 'awaiting_user_form'",
  completo.estado === "awaiting_user_form",
  String(completo.estado)
);

// --- 3. Cliente viejo: el payload sin la clave NO se presume aceptada -------
const viejo = await fila(
  await alta({
    full_name: "Cliente viejo sin la clave",
    adult_confirmed: true,
    empowerlink_consent_accepted: true,
    empowerlink_commitment_accepted: true,
    // daily_checkin_accepted: ausente, como un bundle deployado antes de la 00059
  })
);
ok(
  "si el payload no trae la clave, NO se da por aceptada",
  viejo.acepto === false && viejo.cuando === null,
  `acepto=${viejo.acepto} cuando=${viejo.cuando}`
);

// --- 4. Falta uno solo y la postulacion queda para revision -----------------
const sinTercero = await fila(
  await alta({
    full_name: "Le falta el tercero",
    adult_confirmed: true,
    empowerlink_consent_accepted: true,
    empowerlink_commitment_accepted: true,
    daily_checkin_accepted: false,
  })
);
ok(
  "sin el tercero la postulacion queda en 'needs-review'",
  sinTercero.estado === "needs-review",
  String(sinTercero.estado)
);

// --- 5. La fecha solo existe si el booleano es true ------------------------
const soloFecha = await fila(await alta({ full_name: "Solo fecha", daily_checkin_accepted: false }));
ok(
  "sin aceptar no se escribe fecha (no hay 'rechazado', hay 'no informado')",
  soloFecha.cuando === null,
  String(soloFecha.cuando)
);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
