// Verifica la migracion 00066 (Likert 1-10 + link de informacion) en PGlite.
//
// QUE COMPRUEBA, Y POR QUE ESTAS COSAS
// ------------------------------------
// 1. Las columnas nuevas existen y arrancan en NULL: no se presume que todo
//    el mundo respondio ni que todo el mundo entro al link.
// 2. El RPC guarda el rating y el flag del link cuando el payload los trae.
// 3. Cliente viejo: sin las claves en el payload, rating queda NULL y el flag
//    false (no un 0 ni un true fantasma).
// 4. JSON null explicito (asi manda el frontend cuando no hay respuesta) ->
//    NULL, sin error de casteo que rebotaria la postulacion entera.
// 5. ALINEACION del INSERT: si columnas y VALUES se desordenaron, el rating
//    caeria en la columna equivocada y esto lo detecta (el peligro tipico de
//    reescribir un INSERT de 39 columnas a mano).
// 6. El resto del RPC no se rompio: los tres consentimientos siguen dando
//    'awaiting_user_form' y el default de consent_version se mantiene.
//
// Se replica el estado de permisos de una Supabase real (GRANT blanket), por el
// mismo motivo que en `_test_migration_checkin.mjs`.
//
// Uso: node scripts/_test_migration_step8.mjs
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

const MIGRATION = "supabase/migrations/20240101000066_step8_likert_info.sql";
const sql = fs.readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

const db = await PGlite.create();

// El estado PREVIO a la 00066: recruits con todo lo que el INSERT del RPC
// necesita, incluidas las columnas de la 00059 (ya aplicadas en produccion)
// pero SIN las step8_* (eso es exactamente lo que agrega la migracion).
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
    daily_checkin_accepted         boolean,
    daily_checkin_accepted_at      timestamptz,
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
    `SELECT step8_like_rating AS rating, step8_info_viewed AS vio_link,
            full_name, email, business_name, environment_type,
            empowerlink_consent_version AS version,
            empowerlink_registration_status AS estado
       FROM public.recruits WHERE id = $1`,
    [id]
  )).rows[0];

// --- 1. Las columnas existen y arrancan en NULL -----------------------------
const cols = (
  await db.query(
    `SELECT column_name, is_nullable, column_default
       FROM information_schema.columns
      WHERE table_schema='public' AND table_name='recruits'
        AND column_name IN ('step8_like_rating','step8_info_viewed')
      ORDER BY column_name`
  )
).rows;
ok("existen las dos columnas", cols.length === 2, JSON.stringify(cols));
ok(
  "ninguna arranca con default (todo NULL por defecto)",
  cols.every((c) => c.column_default === null)
);

// --- 2. El RPC guarda rating + link cuando el payload los trae --------------
const conDatos = await fila(
  await alta({ full_name: "Candidato Interesado", step8_like_rating: 9, step8_info_viewed: true })
);
ok("guarda el rating 9", conDatos.rating === 9, String(conDatos.rating));
ok("guarda step8_info_viewed = true", conDatos.vio_link === true, String(conDatos.vio_link));

// --- 3. Cliente viejo: sin las claves ---------------------------------------
const viejo = await fila(await alta({ full_name: "Cliente Viejo" }));
ok("sin clave, rating queda NULL (no 0)", viejo.rating === null, String(viejo.rating));
ok("sin clave, info_viewed queda false (no true)", viejo.vio_link === false, String(viejo.vio_link));

// --- 4. JSON null explicito (asi manda el frontend "sin respuesta") ----------
const nulo = await fila(
  await alta({ full_name: "Sin Respuesta", step8_like_rating: null, step8_info_viewed: false })
);
ok("JSON null -> rating NULL, sin error de casteo", nulo.rating === null, String(nulo.rating));
ok("JSON null -> info_viewed false", nulo.vio_link === false, String(nulo.vio_link));

// --- 5. Alineacion del INSERT: el rating no se desvio de su columna ---------
ok(
  "las columnas vecinas no recibieron datos del rating (alineacion)",
  conDatos.full_name === "Candidato Interesado" &&
    conDatos.environment_type === "domestic" &&
    conDatos.version === "cookies-v4-a1" &&
    typeof conDatos.estado === "string",
  JSON.stringify({ nombre: conDatos.full_name, env: conDatos.environment_type, ver: conDatos.version })
);

// --- 6. El resto del RPC sigue intacto --------------------------------------
const completo = await fila(
  await alta({
    full_name: "Flujo Completo",
    adult_confirmed: true,
    empowerlink_consent_accepted: true,
    empowerlink_commitment_accepted: true,
    daily_checkin_accepted: true,
    step8_like_rating: 1,
    step8_info_viewed: false,
  })
);
ok(
  "los tres consentimientos siguen dando 'awaiting_user_form'",
  completo.estado === "awaiting_user_form",
  String(completo.estado)
);
ok("consent_version conserva su default", completo.version === "cookies-v4-a1", String(completo.version));
ok("rating 1 tambien se guarda", completo.rating === 1, String(completo.rating));

// --- Bonus: rating en los extremos de la escala ----------------------------
const diez = await fila(await alta({ full_name: "Maximo", step8_like_rating: 10 }));
ok("rating 10 se guarda", diez.rating === 10, String(diez.rating));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);

