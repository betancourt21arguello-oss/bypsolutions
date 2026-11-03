// Prueba de la migracion 20261103000007_tier2_en_mi_equipo.sql en PGlite.
//
// Uso: node scripts/_test_migration_tier2_equipo.mjs
//
// Verifica que:
//   * el SQL aplique completo y sea idempotente,
//   * get_equipo() una Tier 1 + la Tier 2 aprobada del MISMO reclutador,
//   * get_equipo_global() incluya la Tier 2 aprobada,
//   * tier2_minute_credentials() solo responda al dueno o a un supervisor.
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const sql = fs.readFileSync(
  new URL("../supabase/migrations/20261103000008_tier2_en_mi_equipo.sql", import.meta.url),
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

  CREATE SCHEMA IF NOT EXISTS auth;

  CREATE OR REPLACE FUNCTION auth.uid()
  RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid;
  $$;

  CREATE TABLE IF NOT EXISTS public.recruiters (
    id uuid PRIMARY KEY,
    full_name text,
    email text,
    role text DEFAULT 'reclutador'
  );

  CREATE TABLE IF NOT EXISTS public.equipo_empowerlink (
    id uuid,
    nombre text,
    horas_aprobadas text,
    no_aprobadas text,
    supervisor text,
    flag text,
    suppervisot_id uuid,
    participante_id text,
    tiene_headmount boolean,
    estado text,
    inactivados boolean,
    estado_devolucion_headmount text,
    guia_devolucion_headmount text,
    reingreso_recomendado boolean,
    comentario_reingreso text,
    motivo_inactivacion text,
    justificacion text,
    justificacion_at timestamptz,
    justificacion_by uuid,
    fuente text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    origen text NOT NULL DEFAULT 'equipo'
  );

  CREATE TABLE IF NOT EXISTS public.equipo_tier2 (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now(),
    status text DEFAULT 'incomplete',
    aprobacion_status text,
    email text,
    full_name text,
    recruiter_id uuid,
    reclutador_alias text,
    supervisor text,
    headmount_propio boolean DEFAULT false,
    headmount_contract_signed boolean DEFAULT false,
    horas_aprobadas text NOT NULL DEFAULT '0',
    no_aprobadas text NOT NULL DEFAULT '0',
    flag text
  );

  CREATE TABLE IF NOT EXISTS public.minute_credentials (
    equipo_tier2_id uuid PRIMARY KEY REFERENCES public.equipo_tier2(id) ON DELETE CASCADE,
    email text NOT NULL,
    password text NOT NULL,
    created_at timestamptz,
    error text
  );

  INSERT INTO public.recruiters (id, full_name, email, role) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Daniela Reclutadora', 'daniela@example.com', 'reclutador'),
    ('22222222-2222-2222-2222-222222222222', 'Otra Reclutadora', 'otra@example.com', 'reclutador'),
    ('33333333-3333-3333-3333-333333333333', 'Super Visor', 'super@example.com', 'supervisor');

  INSERT INTO public.equipo_empowerlink
    (id, nombre, horas_aprobadas, no_aprobadas, supervisor, suppervisot_id, participante_id, tiene_headmount)
  VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Agente Tier 1', '12', '0', 'Daniela Reclutadora',
     '11111111-1111-1111-1111-111111111111', '987', true);

  INSERT INTO public.equipo_tier2
    (id, status, aprobacion_status, email, full_name, recruiter_id, reclutador_alias, supervisor, headmount_propio)
  VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'complete', 'aprobado', 'nuevo@example.com', 'Agente Tier 2',
     '11111111-1111-1111-1111-111111111111', 'daniela', 'Daniela Reclutadora', true),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'complete', 'aprobado', 'ajeno@example.com', 'Agente Ajeno',
     '22222222-2222-2222-2222-222222222222', 'otra', 'Otra Reclutadora', false),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'complete', 'pendiente', 'pendiente@example.com', 'Agente Pendiente',
     '11111111-1111-1111-1111-111111111111', 'daniela', 'Daniela Reclutadora', false);

  INSERT INTO public.minute_credentials (equipo_tier2_id, email, password, created_at)
  VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'nuevo@example.com', 'ByPtest123', now());
`);

for (let i = 0; i < 2; i++) {
  try {
    await db.exec(sql);
    console.log(i === 0 ? "[OK] la migracion se aplica completa" : "[OK] es idempotente");
  } catch (e) {
    console.log(`[FALLO] aplicacion #${i + 1}:`, e.message);
    fallos++;
  }
}

const setUid = async (uid) => {
  await db.query(`SELECT set_config('test.uid', $1, false)`, [uid]);
};

await setUid("11111111-1111-1111-1111-111111111111");
const equipo = await db.query(
  `SELECT nombre, supervisor, participante_id, tiene_minute
   FROM public.get_equipo('11111111-1111-1111-1111-111111111111')
   ORDER BY nombre`
);
ok("get_equipo devuelve Tier 1 + Tier 2 aprobado del reclutador", equipo.rows.length === 2, `${equipo.rows.length} filas`);
ok(
  "get_equipo no incluye Tier 2 de otro reclutador ni pendientes",
  equipo.rows.every((r) => r.nombre !== "Agente Ajeno" && r.nombre !== "Agente Pendiente"),
  JSON.stringify(equipo.rows.map((r) => r.nombre))
);
const tier2 = equipo.rows.find((r) => r.nombre === "Agente Tier 2");
ok("Tier 2 aparece con participante_id t2:", tier2?.participante_id === "t2:bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
ok("Tier 2 aprobado tiene_minute = true", tier2?.tiene_minute === true);
ok("Tier 1 conserva tiene_minute = false", equipo.rows.find((r) => r.nombre === "Agente Tier 1")?.tiene_minute === false);

const global = await db.query(
  `SELECT nombre, fuente, tiene_minute, es_tier2 FROM public.get_equipo_global() ORDER BY nombre`
);
ok("get_equipo_global incluye Tier 1 + 2 Tier 2 aprobadas", global.rows.length === 3, `${global.rows.length} filas`);
ok(
  "Global marca la fuente Tier 2",
  global.rows.filter((r) => r.fuente === "Tier 2").length === 2
);
ok(
  "Global marca es_tier2 solo en las filas Tier 2",
  global.rows.filter((r) => r.es_tier2).length === 2 &&
    global.rows.find((r) => r.nombre === "Agente Tier 1")?.es_tier2 === false
);
ok(
  "Global expone tiene_minute solo donde hay credenciales",
  global.rows.find((r) => r.nombre === "Agente Tier 2")?.tiene_minute === true &&
    global.rows.find((r) => r.nombre === "Agente Ajeno")?.tiene_minute === false
);

const credDueno = await db.query(
  `SELECT public.tier2_minute_credentials('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') AS r`
);
ok(
  "el dueno obtiene correo y clave",
  credDueno.rows[0].r.ok === true &&
    credDueno.rows[0].r.email === "nuevo@example.com" &&
    credDueno.rows[0].r.password === "ByPtest123",
  JSON.stringify(credDueno.rows[0].r)
);

await setUid("22222222-2222-2222-2222-222222222222");
const credAjeno = await db.query(
  `SELECT public.tier2_minute_credentials('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') AS r`
);
ok("otro reclutador no puede leer las credenciales", credAjeno.rows[0].r.ok === false && credAjeno.rows[0].r.reason === "not_allowed");

await setUid("33333333-3333-3333-3333-333333333333");
const credSuper = await db.query(
  `SELECT public.tier2_minute_credentials('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') AS r`
);
ok("un supervisor si puede leer las credenciales", credSuper.rows[0].r.ok === true);

await setUid(null);
const credAnon = await db.query(
  `SELECT public.tier2_minute_credentials('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') AS r`
);
ok("sin sesion no hay credenciales", credAnon.rows[0].r.ok === false && credAnon.rows[0].r.reason === "not_authenticated");

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
await db.close().catch(() => {});
process.exit(fallos === 0 ? 0 : 1);
