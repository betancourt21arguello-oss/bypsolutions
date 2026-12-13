import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const sql = fs.readFileSync(
  new URL("../supabase/migrations/20261212000001_onboarding_headmount.sql", import.meta.url),
  "utf8"
);
// La correccion del vinculo (equipo_empowerlink.id = recruits.id) y el
// vinculo quiz<->apply viven en la migracion posterior: se aplican las dos.
const sqlVinculo = fs.readFileSync(
  new URL("../supabase/migrations/20261213000001_onboarding_vinculo_quiz_apply.sql", import.meta.url),
  "utf8"
);

const supervisorUid = "11111111-1111-1111-1111-111111111111";
const adminUid = "22222222-2222-2222-2222-222222222222";
const recruitA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const recruitB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

let currentUid = supervisorUid;
const db = await PGlite.create();
let failed = false;

const check = (condition, label, extra = "") => {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${extra ? ` :: ${extra}` : ""}`);
  if (!condition) failed = true;
};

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
      whatsapp text,
      address text,
      estado text,
      municipio text,
      parroquia text,
      zoom_office text,
      minute_status text,
      minute_email text,
      minute_created_at timestamptz,
      minute_error text
    );

    CREATE TABLE public."formulario-aitrainer" (
      id bigserial PRIMARY KEY,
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

    INSERT INTO public.recruiters (id, role) VALUES
      ('${supervisorUid}', 'supervisor'),
      ('${adminUid}', 'admin');

    INSERT INTO public.recruits (id, full_name, email, id_number, whatsapp, address, estado, municipio, parroquia, zoom_office, minute_status)
    VALUES
      ('${recruitA}', 'Ana Perez', 'a@example.com', 'V-12345678', '04121234567', 'Calle 1', 'Miranda', 'Sucre', 'Leoncio Martinez', 'ZOOM Chacao', 'pending'),
      ('${recruitB}', 'Bruno Gomez', 'b@example.com', 'V-87654321', '04147654321', 'Calle 2', 'Carabobo', 'Valencia', 'Catedral', 'ZOOM Valencia', 'pending');

    -- Ana es el caso de produccion: equipo_empowerlink.id = recruits.id y
    -- participante_id = uuid del participante EN EmpowerLink (que jamas iguala
    -- al recruits.id). Antes del arreglo, Ana no aparecia (join daba 0 filas).
    INSERT INTO public.equipo_empowerlink (nombre, id, flag, participante_id, suppervisot_id, origen, inactivados)
    VALUES
      ('Ana Perez', '${recruitA}', 'falta firma', '8bb9b772-1111-2222-3333-444444444444', '${supervisorUid}', 'apply', false),
      ('Bruno Gomez', NULL, 'firma y capacitacion al dia', '${recruitB}', '${supervisorUid}', 'apply', false);

    INSERT INTO public.recruit_headmount_contracts (recruit_id, signed_at)
    VALUES ('${recruitB}', now());
  `);

  await db.exec(sql);
  await db.exec(sqlVinculo);

  const onboarding = async () =>
    (await db.query("SELECT * FROM public.get_onboarding_equipo($1)", [supervisorUid])).rows;

  // 1. get_onboarding_equipo devuelve las dos filas activas con sus columnas.
  let rows = await onboarding();
  check(rows.length === 2, "get_onboarding_equipo devuelve las 2 filas activas");
  const ana = rows.find((r) => r.nombre === "Ana Perez");
  const bruno = rows.find((r) => r.nombre === "Bruno Gomez");
  check(ana?.recruit_id === recruitA, "Ana trae recruit_id");
  check(ana?.flag === "falta firma", "Ana conserva su flag");
  check(ana?.decision === null, "Ana no tiene decision todavia");
  check(Boolean(bruno?.contrato_firmado_at), "Bruno trae contrato firmado");

  // 2. Decision enviar sin modo de envio -> error.
  await db.query("SELECT public.rpc_onboarding_decidir($1, $2, $3)", [recruitB, "enviar", null])
    .then(
      () => check(false, "enviar sin modo de envio debe fallar"),
      (e) => check(/modo de envio/i.test(String(e.message)), "enviar sin modo de envio falla", e.message)
    );

  // 3. Decision enviar con modo de envio.
  const envio = (await db.query("SELECT public.rpc_onboarding_decidir($1, $2, $3)", [recruitB, "enviar", "cobro_destino"])).rows[0].rpc_onboarding_decidir;
  check(envio.ok === true && envio.shipping_mode === "cobro_destino", "decision enviar guardada", JSON.stringify(envio));

  // 4. La vista expone la fila para la hoja datos.
  const vista = (await db.query("SELECT * FROM public.v_headmount_envios WHERE decision = 'enviar'")).rows;
  check(vista.length === 1 && vista[0].full_name === "Bruno Gomez", "v_headmount_envios trae la fila de enviar");
  check(vista[0].zoom_office === "ZOOM Valencia", "la vista trae la oficina ZOOM");

  // 5. Cambiar la decision a vender (upsert, no duplica).
  await db.query("SELECT public.rpc_onboarding_decidir($1, $2, $3)", [recruitB, "vender", null]);
  const ventas = (await db.query("SELECT * FROM public.v_headmount_envios WHERE decision = 'vender'")).rows;
  const datos = (await db.query("SELECT * FROM public.v_headmount_envios WHERE decision = 'enviar'")).rows;
  check(ventas.length === 1 && datos.length === 0, "al cambiar a vender sale de datos y entra en ventas");
  const total = (await db.query("SELECT count(*)::int AS n FROM public.recruit_headmount_decision")).rows[0].n;
  check(total === 1, "una sola fila de decision por recruit", `filas=${total}`);

  // 6. Decision propio marca tiene_headmount y no va a ninguna hoja.
  await db.query("SELECT public.rpc_onboarding_decidir($1, $2, $3)", [recruitA, "propio", null]);
  const ana2 = (await onboarding()).find((r) => r.nombre === "Ana Perez");
  check(ana2?.decision === "propio", "Ana quedo como propio");
  const conHeadmount = (await db.query(
    "SELECT tiene_headmount FROM public.equipo_empowerlink WHERE nombre = 'Ana Perez'"
  )).rows[0].tiene_headmount;
  check(conHeadmount === true, "propio marca tiene_headmount");
  const hoja = (await db.query("SELECT count(*)::int AS n FROM public.v_headmount_envios")).rows[0].n;
  check(hoja === 1, "propio no agrega filas a las hojas", `filas=${hoja}`);

  // 7. Eliminar: deja de aparecer en el portal.
  const elim = (await db.query("SELECT public.rpc_onboarding_eliminar($1)", [recruitA])).rows[0].rpc_onboarding_eliminar;
  check(elim.ok === true, "eliminar ok");
  rows = await onboarding();
  check(rows.length === 1 && rows[0].nombre === "Bruno Gomez", "la persona eliminada ya no sale en el portal");

  // 8. Un reclutador no puede aprobar.
  await db.exec(`
    INSERT INTO public.recruiters (id, role) VALUES ('33333333-3333-3333-3333-333333333333', 'reclutador');
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '33333333-3333-3333-3333-333333333333'::uuid $$;
  `);
  await db.query("SELECT public.rpc_onboarding_decidir($1, $2, $3)", [recruitB, "propio", null])
    .then(
      () => check(false, "un reclutador NO debe poder aprobar"),
      (e) => check(/supervisores y admins/i.test(String(e.message)), "un reclutador no puede aprobar", e.message)
    );
} catch (e) {
  failed = true;
  console.error("ERROR:", e);
} finally {
  await db.close();
}

console.log(failed ? "\nFALLARON PRUEBAS" : "\nTODO OK");
process.exit(failed ? 1 : 0);
