import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migration = fs.readFileSync(
  new URL("../supabase/migrations/20261029000005_empowerlink_calidad_detail.sql", import.meta.url),
  "utf8"
);
const db = await PGlite.create();

await db.exec(`
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('test.uid', true), '')::uuid
  $$;
  CREATE FUNCTION public._byp_norm2(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT lower(regexp_replace(coalesce($1, ''), '[^a-zA-Z0-9]', '', 'g'))
  $$;
  CREATE TABLE public.recruiters (id uuid PRIMARY KEY, role text NOT NULL);
  CREATE TABLE public.equipo_empowerlink (
    nombre text PRIMARY KEY,
    fuente text,
    suppervisot_id uuid
  );
  CREATE TABLE public.podio_comercios_asignado (
    nombre_comercio text PRIMARY KEY,
    supervisor_id uuid NOT NULL
  );
  CREATE TABLE public.podio_comercios (
    empresa_id text,
    empresa text,
    nombre text,
    medida text,
    vista text,
    total_horas numeric,
    fecha date,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.empowerlink_calidad (
    data_id text PRIMARY KEY,
    nombre text NOT NULL,
    empresa text,
    categoria text,
    feedback_titulo text,
    lo_que_pide_cliente text,
    feedback_detalles jsonb,
    aviso_cliente text,
    detalle_mejora text,
    tendencia text,
    avisos_numero integer,
    avisos_limite integer,
    aviso_expira date,
    actualizado_at timestamptz NOT NULL DEFAULT now(),
    notificado boolean NOT NULL DEFAULT false
  );
`);

await db.exec(migration);
await db.exec(migration);

await assert.rejects(
  db.query("SELECT * FROM public.get_empresas_ranking_calidad()"),
  /Se requiere iniciar sesión/
);

const adminId = "11111111-1111-4111-8111-111111111111";
await db.query("INSERT INTO public.recruiters (id, role) VALUES ($1, 'admin')", [adminId]);
await db.query(
  "INSERT INTO public.equipo_empowerlink (nombre, fuente) VALUES ('Norjelis Alejo', '+58Cars')"
);
await db.query(
  `INSERT INTO public.podio_comercios
    (empresa_id, empresa, nombre, medida, vista, total_horas, fecha)
   VALUES
    ('company-1', '+58Cars', 'Norjelis Alejo', 'prod', 'empresa', 18.8, current_date),
    ('company-1', '+58Cars', 'Norjelis Alejo', 'apr', 'empresa', 7.2, current_date)`
);
await db.query(
  `INSERT INTO public.empowerlink_calidad
    (data_id, nombre, empresa, categoria, feedback_titulo, lo_que_pide_cliente, feedback_detalles)
   VALUES ('qc-1', 'Norjelis Alejo', '+58Cars', 'Medio', 'Cámara mal puesta',
           'Ponte la cámara en la cabeza y graba en primera persona.',
           '[{"titulo":"Cámara mal puesta","lo_que_pide_cliente":"Ponte la cámara en la cabeza y graba en primera persona."}]'::jsonb)`
);
await db.query(
  `INSERT INTO public.empowerlink_calidad_cuentas
    (data_id, cuenta_key, empresa, etiqueta, es_actual, estado, horas_subidas, horas_aceptadas,
     horas_pendientes, horas_rechazadas, porcentaje_rechazado, rechazos_14d, ultima_actividad)
   VALUES ('qc-1', 'actual', '+58Cars', 'Cuenta actual', true, 'Activa', 39.4, 20.4, 19, 0, '0 %', 0, '28 oct, 19:39')`
);
await db.query("SELECT set_config('test.uid', $1, false)", [adminId]);

const { rows } = await db.query("SELECT * FROM public.get_empresas_ranking_calidad()");
assert.equal(rows.length, 1);
assert.equal(rows[0].empresa, "+58Cars");
assert.equal(Number(rows[0].horas_producidas_14d), 18.8);
assert.equal(Number(rows[0].horas_aprobadas_14d), 7.2);
assert.equal(rows[0].personas[0].nombre, "Norjelis Alejo");
assert.equal(Number(rows[0].personas[0].horas_producidas_14d), 18.8);
assert.equal(Number(rows[0].personas[0].horas_aprobadas_14d), 7.2);
assert.equal(rows[0].feedback[0].feedback_titulo, "Cámara mal puesta");
assert.equal(rows[0].feedback[0].lo_que_pide_cliente, "Ponte la cámara en la cabeza y graba en primera persona.");
assert.equal(rows[0].feedback[0].feedback_detalles[0].titulo, "Cámara mal puesta");
assert.equal(rows[0].feedback[0].cuentas[0].estado, "Activa");
assert.equal(Number(rows[0].feedback[0].cuentas[0].horas_subidas), 39.4);
assert.equal(Number(rows[0].feedback[0].cuentas[0].horas_aceptadas), 20.4);
assert.equal(rows[0].feedback[0].cuentas[0].ultima_actividad, "28 oct, 19:39");

const recruiterId = "22222222-2222-4222-8222-222222222222";
await db.query("INSERT INTO public.recruiters (id, role) VALUES ($1, 'recruiter')", [recruiterId]);
await db.query("SELECT set_config('test.uid', $1, false)", [recruiterId]);
await assert.rejects(
  db.query("SELECT * FROM public.get_empresas_ranking_calidad()"),
  /Acceso denegado/
);

const supervisorId = "33333333-3333-4333-8333-333333333333";
await db.query("INSERT INTO public.recruiters (id, role) VALUES ($1, 'supervisor')", [supervisorId]);
await db.query("UPDATE public.equipo_empowerlink SET suppervisot_id = $1 WHERE nombre = 'Norjelis Alejo'", [supervisorId]);
await db.query(
  "INSERT INTO public.podio_comercios_asignado (nombre_comercio, supervisor_id) VALUES ('Norjelis Alejo', $1)",
  [supervisorId]
);
await db.query(
  "INSERT INTO public.equipo_empowerlink (nombre, fuente) VALUES ('Maria Sol', '+58Cars')"
);
await db.query(
  `INSERT INTO public.podio_comercios
    (empresa_id, empresa, nombre, medida, vista, total_horas, fecha)
   VALUES
    ('company-1', '+58Cars', 'Maria Sol', 'prod', 'empresa', 4, current_date),
    ('company-1', '+58Cars', 'Maria Sol', 'apr', 'empresa', 1, current_date)`
);
await db.query(
  `INSERT INTO public.empowerlink_calidad
    (data_id, nombre, empresa, feedback_titulo)
   VALUES ('qc-2', 'Maria Sol', '+58Cars', 'Otro aviso')`
);
await db.query("SELECT set_config('test.uid', $1, false)", [supervisorId]);
const supervisorResult = await db.query("SELECT * FROM public.get_empresas_ranking_calidad()");
assert.equal(supervisorResult.rows.length, 1);
assert.equal(Number(supervisorResult.rows[0].horas_producidas_14d), 18.8);
assert.equal(Number(supervisorResult.rows[0].horas_aprobadas_14d), 7.2);
assert.equal(supervisorResult.rows[0].personas.length, 1);
assert.equal(supervisorResult.rows[0].personas[0].nombre, "Norjelis Alejo");
assert.equal(supervisorResult.rows[0].feedback.length, 1);
assert.equal(supervisorResult.rows[0].feedback[0].nombre, "Norjelis Alejo");

await db.close();

console.log("Empresas dashboard migration tests passed");
