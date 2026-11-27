import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const migration = fs.readFileSync(
  new URL("../supabase/migrations/20261127150000_eod_empresas_telefonos.sql", import.meta.url),
  "utf8"
);
const db = await PGlite.create();

await db.exec(`
  CREATE ROLE anon;
  CREATE ROLE authenticated;
  CREATE SCHEMA auth;
  CREATE FUNCTION public._byp_norm2(text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT lower(regexp_replace(coalesce($1, ''), '[^a-zA-Z0-9]', '', 'g'))
  $$;
  CREATE TABLE public.eod_agent_aliases (
    minute_email text PRIMARY KEY,
    podio_agent text,
    note text,
    empresa text
  );
  CREATE TABLE public.eod_minute_residencial (
    email_minute text,
    fecha date,
    horas_grabadas numeric,
    minutos_grabados_exactos numeric,
    minutos_grabados numeric,
    minutos_rechazados numeric,
    videos_subidos integer,
    sesiones_grabadas integer,
    estado_aprobado_hoy text,
    horas_pagables_semana numeric,
    horas_pagables_mes numeric,
    empresa_modo text,
    empresa text,
    updated_at timestamptz
  );
  CREATE TABLE public.podio_comercios (
    empresa text,
    nombre text,
    fecha date
  );
  CREATE TABLE public.podio_comercios_asignado (
    nombre_comercio text,
    supervisor_nombre text,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note, empresa) VALUES
    ('kevinmecaia@proton.me',            'Kevin Rodriguez',             'empresa-comodato', 'MECA GARAGE'),
    ('peroljack@gmail.com',               'Alvaro Sepulveda',            'empresa-comodato', 'Inversiones Telotengo CA'),
    ('andymecaia@proton.me',              'Andy Meca',                   'empresa-comodato', 'MECA GARAGE'),
    ('ajferrer1993@gmail.com',            'Armando Jose Ferrer González','empresa-comodato', 'MECA GARAGE'),
    ('r9jrod@gmail.com',                  'Jesus Rodriguez Rodriguez',   'empresa-comodato', '58Cars'),
    ('sotoalvarezantoniojesus@gmail.com', 'Jesus Rodriguez',             'empresa-comodato', '58Cars'),
    ('jgpp8262@gmail.com',                'Jose Gregorio Pino Pimentel', 'empresa-comodato', 'Empresas Polar'),
    ('miguelalbertoalvarez2@gmail.com',   'Miguel Alberto Alvarez Moreno','empresa-comodato','INVERSIONES ALKO, C.A'),
    ('juan.carlos5@empowerlinkbpo.net',   'Juan Carlos Prado Music',     'empresa-comodato', 'Juan Carlos Prado Music'),
    ('visetecagmcay2026@gmail.com',       'Luis Miguel Villegas Olarte', 'empresa-comodato', 'VISETECA'),
    ('otro@empresa.com',                  'Otro Agente',                 'empresa-comodato', 'Empresa Sin Telefono');
`);

// Idempotente: aplicar dos veces.
await db.exec(migration);
await db.exec(migration);

// Columna telefono presente.
const col = await db.query(
  "SELECT 1 FROM information_schema.columns WHERE table_name='eod_agent_aliases' AND column_name='telefono'"
);
assert.equal(col.rows.length, 1, "columna telefono debe existir");

// Seeds de telefono aplicados.
const tel = await db.query(
  "SELECT minute_email, telefono FROM public.eod_agent_aliases ORDER BY minute_email"
);
const porEmail = Object.fromEntries(tel.rows.map((r) => [r.minute_email, r.telefono]));
assert.equal(porEmail["kevinmecaia@proton.me"], "MECA-1");
assert.equal(porEmail["peroljack@gmail.com"], "MECA-1");
assert.equal(porEmail["andymecaia@proton.me"], "MECA-2");
assert.equal(porEmail["ajferrer1993@gmail.com"], "MECA-2");
assert.equal(porEmail["r9jrod@gmail.com"], "58Cars-1");
assert.equal(porEmail["sotoalvarezantoniojesus@gmail.com"], "58Cars-2");
assert.equal(porEmail["jgpp8262@gmail.com"], "Polar-1");
assert.equal(porEmail["miguelalbertoalvarez2@gmail.com"], "ALKO-1");
assert.equal(porEmail["juan.carlos5@empowerlinkbpo.net"], "JCPM-1");
assert.equal(porEmail["visetecagmcay2026@gmail.com"], "VISETECA-1");
assert.equal(porEmail["otro@empresa.com"], null, "correo no sembrado queda NULL");

// Reportes: MECA-1 (kevin 2h + peroljack 1.5h) y MECA-2 (andy 1h) el mismo dia.
await db.exec(`
  INSERT INTO public.eod_minute_residencial
    (email_minute, fecha, horas_grabadas, minutos_rechazados, videos_subidos, sesiones_grabadas, estado_aprobado_hoy)
  VALUES
    ('kevinmecaia@proton.me',  '2026-11-26', 2.0, 0, 3, 2, 'aprobado'),
    ('peroljack@gmail.com',     '2026-11-26', 1.5, 0, 2, 1, 'aprobado'),
    ('andymecaia@proton.me',    '2026-11-26', 1.0, 0, 1, 1, 'pendiente');
`);

const { rows } = await db.query(
  "SELECT minute_email, telefono, fecha, horas_validas FROM public.get_empresas_eod('2026-11-26','2026-11-26') ORDER BY minute_email"
);
const porCorreo = Object.fromEntries(rows.map((r) => [r.minute_email, r]));

assert.equal(porCorreo["kevinmecaia@proton.me"].telefono, "MECA-1");
assert.equal(porCorreo["peroljack@gmail.com"].telefono, "MECA-1");
assert.equal(Number(porCorreo["kevinmecaia@proton.me"].horas_validas), 2.0);
assert.equal(Number(porCorreo["peroljack@gmail.com"].horas_validas), 1.5);

// El telefono MECA-1 suma 3.5 h entre sus dos cuentas.
const meca1 = rows
  .filter((r) => r.telefono === "MECA-1" && r.fecha)
  .reduce((s, r) => s + Number(r.horas_validas), 0);
assert.equal(meca1, 3.5, "MECA-1 debe sumar las horas de sus dos cuentas");

// Cuenta sin reporte devuelve fila con fecha NULL (para alertas).
const sinReporte = rows.find((r) => r.minute_email === "visetecagmcay2026@gmail.com");
assert.ok(sinReporte, "debe existir fila para la cuenta sin reporte");
assert.equal(sinReporte.fecha, null);

await db.close();

console.log("EOD empresas telefonos migration tests passed");