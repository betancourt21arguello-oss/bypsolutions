import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const base = fs.readFileSync(
  new URL("../supabase/migrations/20261127150000_eod_empresas_telefonos.sql", import.meta.url),
  "utf8"
);
const asig = fs.readFileSync(
  new URL("../supabase/migrations/20261127160000_asignar_juan_carlos_francisco.sql", import.meta.url),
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
    email_minute text, fecha date, horas_grabadas numeric,
    minutos_grabados_exactos numeric, minutos_grabados numeric,
    minutos_rechazados numeric, videos_subidos integer, sesiones_grabadas integer,
    estado_aprobado_hoy text, horas_pagables_semana numeric, horas_pagables_mes numeric,
    empresa_modo text, empresa text, updated_at timestamptz
  );
  CREATE TABLE public.podio_comercios (empresa text, nombre text, fecha date);
  CREATE TABLE public.podio_comercios_asignado (
    nombre_comercio text PRIMARY KEY,
    supervisor_id uuid,
    supervisor_nombre text,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note, empresa) VALUES
    ('juan.carlos5@empowerlinkbpo.net', 'Juan Carlos Prado Music', 'empresa-comodato', 'Juan Carlos Prado Music');
`);

await db.exec(base);
await db.exec(asig);
await db.exec(asig); // idempotente

const { rows } = await db.query(
  "SELECT minute_email, supervisor_nombre FROM public.get_empresas_eod('2026-11-26','2026-11-26') WHERE minute_email = 'juan.carlos5@empowerlinkbpo.net'"
);
assert.equal(rows.length, 1);
assert.equal(rows[0].supervisor_nombre, "Francisco Eloy Campos Medrano");

await db.close();
console.log("Asignacion Juan Carlos -> Francisco OK");