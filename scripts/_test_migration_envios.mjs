// Prueba de supabase/migrations/20261222151040_headmount_envios.sql en PGlite.
// auth.uid(), vault y pg_net se simulan; los permisos por defecto de Supabase
// (EXECUTE/ALL para anon y authenticated) se reproducen para probar los REVOKE.
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const read = (name) =>
  fs.readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

const SUP = "11111111-1111-1111-1111-111111111111";
const ADMIN = "22222222-2222-2222-2222-222222222222";
const RECLUTADOR = "33333333-3333-3333-3333-333333333333";
const OTRO_SUP = "44444444-4444-4444-4444-444444444444";
const A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

const db = await PGlite.create();
let failed = false;
const check = (condition, label, extra = "") => {
  console.log(`${condition ? "PASS" : "FAIL"}  ${label}${!condition && extra ? ` :: ${extra}` : ""}`);
  if (!condition) failed = true;
};
const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const one = async (sql, params = []) => (await rows(sql, params))[0];
const como = (uid) => db.query("SELECT set_config('test.uid', $1, false)", [uid]);
const falla = async (label, pattern, fn) => {
  try {
    await fn();
    check(false, label, "no fallo");
  } catch (e) {
    check(pattern.test(String(e.message)), label, e.message);
  }
};
const decidir = async (recruit, decision, modo = null, envio = null) =>
  (await one("SELECT public.rpc_onboarding_decidir($1, $2, $3, $4) AS r", [recruit, decision, modo, envio && JSON.stringify(envio)])).r;
const actualizar = async (id, cambios) =>
  (await one("SELECT public.rpc_envio_actualizar($1, $2) AS r", [id, JSON.stringify(cambios)])).r;
const envio = (recruit) => one("SELECT * FROM public.headmount_envios WHERE recruit_id = $1", [recruit]);
const llamadas = async () => (await one("SELECT count(*)::int AS n FROM net.calls")).n;
const headmount = async (recruit) =>
  (await one("SELECT tiene_headmount FROM public.equipo_empowerlink WHERE id = $1", [recruit])).tiene_headmount;

try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;

    CREATE SCHEMA vault;
    CREATE TABLE vault.decrypted_secrets (name text, decrypted_secret text);
    INSERT INTO vault.decrypted_secrets VALUES
      ('tier2_project_url', 'https://demo.supabase.co'), ('tier2_anon_key', 'anon-demo');

    CREATE SCHEMA net;
    CREATE TABLE net.calls (url text, headers jsonb);
    CREATE FUNCTION net.http_post(url text, body jsonb DEFAULT '{}', params jsonb DEFAULT '{}',
      headers jsonb DEFAULT '{}', timeout_milliseconds int DEFAULT 5000)
    RETURNS bigint LANGUAGE sql AS $$ INSERT INTO net.calls VALUES (url, headers); SELECT 1::bigint $$;

    CREATE TABLE public.recruiters (id uuid PRIMARY KEY, role text NOT NULL, full_name text NOT NULL);
    CREATE TABLE public.recruits (
      id uuid PRIMARY KEY, full_name text, email text, id_number text, whatsapp text, address text,
      estado text, municipio text, parroquia text, zoom_office text,
      minute_status text, minute_email text, minute_created_at timestamptz, minute_error text
    );
    CREATE TABLE public."formulario-aitrainer" (
      id bigserial PRIMARY KEY, whatsapp text, email text, id_number text, recruit_id uuid,
      disqualified boolean DEFAULT false
    );
    CREATE TABLE public.equipo_empowerlink (
      nombre text NOT NULL, id uuid, flag text, participante_id text, suppervisot_id uuid,
      origen text, inactivados boolean NOT NULL DEFAULT false, motivo_inactivacion text,
      tiene_headmount boolean NOT NULL DEFAULT false
    );
    CREATE TABLE public.recruit_headmount_contracts (recruit_id uuid PRIMARY KEY, signed_at timestamptz);

    INSERT INTO public.recruiters VALUES
      ('${SUP}', 'supervisor', 'Sofia Supervisora'), ('${ADMIN}', 'admin', 'Ada Admin'),
      ('${RECLUTADOR}', 'reclutador', 'Raul'), ('${OTRO_SUP}', 'supervisor', 'Otro Sup');
    INSERT INTO public.recruits (id, full_name, id_number, whatsapp, address, estado, municipio, parroquia, zoom_office)
    VALUES
      ('${A}', 'Ana Perez', 'V-12345678', '04121234567', 'Calle 1', 'Miranda', 'Sucre', 'Leoncio Martinez', 'ZOOM Chacao'),
      ('${B}', 'Bruno Gomez', 'V-87654321', '04147654321', 'Calle 2', 'Carabobo', 'Valencia', 'Catedral', 'ZOOM Valencia');
    INSERT INTO public.equipo_empowerlink (nombre, id, participante_id, suppervisot_id, origen) VALUES
      ('Ana Perez', '${A}', 'p-ana', '${SUP}', 'apply'), ('Bruno Gomez', '${B}', 'p-bruno', '${SUP}', 'apply');
  `);

  for (const m of [
    "20261212000001_onboarding_headmount.sql",
    "20261213000001_onboarding_vinculo_quiz_apply.sql",
    "20261219000300_onboarding_envio_datos.sql",
    "20261222151040_headmount_envios.sql",
    "20261222151040_headmount_envios.sql", // idempotente
  ]) {
    await db.exec(read(m));
  }

  const firmas = await rows("SELECT pg_get_function_identity_arguments(oid) AS a FROM pg_proc WHERE proname = 'rpc_onboarding_decidir'");
  check(firmas.length === 1, "queda una sola firma de rpc_onboarding_decidir", JSON.stringify(firmas));

  // Decidir "enviar" con los datos confirmados por el supervisor.
  await como(SUP);
  const res = await decidir(A, "enviar", "cobro_destino", {
    nombre: "Ana Maria Perez", cedula: "V-12345678", telefono: "+58 412 1234567",
    direccion: "Av. Nueva 10", estado: "Miranda", municipio: "Sucre",
    parroquia: "Petare", oficina_zoom: "ZOOM La California",
  });
  let e = await envio(A);
  check(res.ok && res.envio_id === e.id, "decidir devuelve el envio", JSON.stringify(res));
  check(e.direccion === "Av. Nueva 10" && e.oficina_zoom === "ZOOM La California", "guarda los datos editados");
  check(e.estatus === "pendiente" && e.aviso_pendiente === "nuevo", "envio pendiente con aviso nuevo");
  check((await llamadas()) === 1, "dispara el aviso una vez");
  const call = await one("SELECT * FROM net.calls");
  check(call.url === "https://demo.supabase.co/functions/v1/envios-notificar" && call.headers.Authorization === "Bearer anon-demo", "POST a la Edge Function con la anon key");
  check((await one("SELECT address FROM public.recruits WHERE id = $1", [A])).address === "Calle 1", "no modifica public.recruits");
  const vista = await one("SELECT * FROM public.v_headmount_envios WHERE recruit_id = $1", [A]);
  check(vista.address === "Av. Nueva 10" && vista.full_name === "Ana Maria Perez" && vista.estatus_envio === "pendiente", "la vista usa los datos del envio");

  // Reclamar avisos (service_role): una sola vez y sin re-disparar.
  await db.exec("SET ROLE service_role");
  const claimed = await rows("SELECT * FROM public.headmount_envios_reclamar_avisos()");
  check(claimed.length === 1 && claimed[0].tipo === "nuevo" && claimed[0].supervisor === "Sofia Supervisora", "reclama el aviso con el supervisor", JSON.stringify(claimed));
  check((await rows("SELECT * FROM public.headmount_envios_reclamar_avisos()")).length === 0, "no se reclama dos veces");
  // Si el correo falla, se restaura sin crear un bucle de reintentos.
  await db.query("UPDATE public.headmount_envios SET aviso_pendiente = 'nuevo', aviso_error = 'resend 500' WHERE id = $1", [e.id]);
  await db.exec("RESET ROLE");
  check((await llamadas()) === 1, "restaurar un aviso fallido no vuelve a disparar");
  await db.exec("SET ROLE service_role");
  const reintento = await rows("SELECT * FROM public.headmount_envios_reclamar_avisos()");
  check(reintento.length === 1, "el siguiente disparo reintenta el fallido");
  await db.query("UPDATE public.headmount_envios SET aviso_enviado_at = now() WHERE id = $1", [e.id]);
  await db.exec("RESET ROLE");

  // Reenviar la misma decision no repite el aviso; cambiar datos si.
  await decidir(A, "enviar", "cobro_destino", {});
  e = await envio(A);
  check(e.aviso_pendiente === null && e.direccion === "Av. Nueva 10", "repetir sin datos conserva el envio y no avisa");
  await decidir(A, "enviar", "envio_pagado", { direccion: "Av. Otra 20" });
  e = await envio(A);
  check(e.aviso_pendiente === "actualizado" && e.direccion === "Av. Otra 20" && e.telefono === "+58 412 1234567", "cambiar datos avisa como actualizado", JSON.stringify(e));
  check((await llamadas()) === 2, "el cambio dispara otro aviso");
  await db.query("UPDATE public.headmount_envios SET aviso_pendiente = NULL WHERE id = $1", [e.id]);

  // Cambiar a vender cancela y avisa; volver a enviar reactiva.
  await decidir(A, "vender");
  e = await envio(A);
  check(e.estatus === "cancelado" && e.aviso_pendiente === "cancelado", "vender cancela el envio ya avisado");
  await decidir(A, "enviar", "cobro_destino", {});
  e = await envio(A);
  check(e.estatus === "pendiente" && e.aviso_pendiente === "nuevo", "volver a enviar lo reactiva como nuevo");

  // Flujo de estados desde la seccion Envios.
  await actualizar(e.id, { estatus: "enviado", guia: "1717818550" });
  e = await envio(A);
  check(e.estatus === "enviado" && e.guia === "1717818550" && e.fecha_envio !== null && e.aviso_pendiente === null, "marcar enviado pone fecha y limpia el aviso");
  await falla("no se cambia la decision de un envio ya enviado", /ya fue enviado/, () => decidir(A, "propio"));
  check((await one("SELECT decision FROM public.recruit_headmount_decision WHERE recruit_id = $1", [A])).decision === "enviar", "la decision no cambio");

  await actualizar(e.id, { estatus: "entregado" });
  e = await envio(A);
  check(e.entregado_at !== null && e.marco_headmount === true && (await headmount(A)) === true, "entregado marca tiene_headmount");
  await actualizar(e.id, { estatus: "enviado" });
  e = await envio(A);
  check(e.entregado_at === null && (await headmount(A)) === false, "corregir un entregado deshace la marca");

  await actualizar(e.id, { estatus_pago: "pagado", comentario: "ok", link_tracking: "https://zoom.red/x" });
  check((await envio(A)).estatus_pago === "pagado", "actualiza pago, comentario y link");
  await falla("rechaza links que no son http(s)", /http/, () => actualizar(e.id, { link_tracking: "javascript:alert(1)" }));
  await falla("rechaza campos no editables", /no editable/i, () => actualizar(e.id, { recruit_id: B }));
  await falla("rechaza estados invalidos", /check constraint/, () => actualizar(e.id, { estatus: "perdido" }));

  // Visibilidad por rol.
  await decidir(B, "enviar", "envio_pagado", { direccion: "Calle 2 bis" });
  check((await rows("SELECT * FROM public.rpc_envios_list()")).length === 2, "el supervisor ve su equipo");
  await como(OTRO_SUP);
  check((await rows("SELECT * FROM public.rpc_envios_list()")).length === 0, "otro supervisor no ve nada");
  await falla("otro supervisor no puede editar", /no encontrado/i, () => actualizar(e.id, { guia: "1" }));
  await falla("otro supervisor no puede decidir", /no pertenece/, () => decidir(A, "enviar", "cobro_destino"));
  await como(ADMIN);
  const todos = await rows("SELECT * FROM public.rpc_envios_list()");
  check(todos.length === 2 && todos.every((r) => r.supervisor === "Sofia Supervisora"), "el admin ve todos con supervisor");
  await como(RECLUTADOR);
  await falla("un reclutador no puede listar", /supervisores y admins/, () => rows("SELECT * FROM public.rpc_envios_list()"));

  // Permisos de los roles de la API.
  await como(SUP);
  await db.exec("SET ROLE anon");
  await falla("anon no ejecuta rpc_envios_list", /permission denied/, () => rows("SELECT * FROM public.rpc_envios_list()"));
  await falla("anon no ejecuta rpc_envio_actualizar", /permission denied/, () => actualizar(e.id, { guia: "1" }));
  await db.exec("RESET ROLE; SET ROLE authenticated");
  await falla("authenticated no lee la tabla", /permission denied/, () => rows("SELECT * FROM public.headmount_envios"));
  await falla("authenticated no reclama avisos", /permission denied/, () => rows("SELECT * FROM public.headmount_envios_reclamar_avisos()"));
  await falla("authenticated no lee la vista", /permission denied/, () => rows("SELECT * FROM public.v_headmount_envios"));
  check((await rows("SELECT * FROM public.rpc_envios_list()")).length === 2, "authenticated si usa el RPC");
  await db.exec("RESET ROLE");

  // Eliminar desde onboarding cancela el envio pendiente.
  await one("SELECT public.rpc_onboarding_eliminar($1)", [B]);
  check((await envio(B)).estatus === "cancelado", "eliminar cancela el envio pendiente");

  // El portal anterior (3 argumentos) sigue funcionando y no manda correo.
  await db.query("DELETE FROM public.headmount_envios WHERE recruit_id = $1", [B]);
  await db.query("UPDATE public.equipo_empowerlink SET inactivados = false WHERE id = $1", [B]);
  const antes = await llamadas();
  await one("SELECT public.rpc_onboarding_decidir($1, $2, $3)", [B, "enviar", "cobro_destino"]);
  const viejo = await envio(B);
  check(viejo.estatus === "pendiente" && viejo.direccion === "Calle 2", "con 3 argumentos se registra con los datos del registro", JSON.stringify(viejo));
  check(viejo.aviso_pendiente === null && (await llamadas()) === antes, "con 3 argumentos no sale correo");
  await actualizar(viejo.id, { avisar: true });
  check((await envio(B)).aviso_pendiente === "nuevo", "se puede avisar despues desde Envios");

  // Si pg_net o vault fallan, el envio se guarda igual.
  await db.exec("DROP TABLE net.calls");
  await actualizar(e.id, { estatus: "pendiente", avisar: true });
  check((await envio(A)).aviso_pendiente !== null, "un fallo al disparar no bloquea el guardado");
} catch (e) {
  failed = true;
  console.error("ERROR:", e);
} finally {
  await db.close();
}

console.log(failed ? "\nFALLARON PRUEBAS" : "\nTODO OK");
process.exit(failed ? 1 : 0);
