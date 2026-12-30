// Cuentas de Minute con sufijo: credencial, vinculo y casos de "Relacionar".
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const ADMIN = '00000000-0000-0000-0000-000000000001';
const SUPERVISOR = '00000000-0000-0000-0000-000000000002';
const db = new PGlite();
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const como = (id) => db.query("SELECT set_config('app.current_user_id', $1, false)", [id]);
const registrar = async (base, sufijo, org = 'JFMVGH4C') =>
  (await rows('SELECT * FROM public.minute_registrar_cuenta_sufijo($1,$2,$3)', [base, sufijo, org]))[0];
const alias = async (email) =>
  (await rows('SELECT podio_agent, note FROM public.eod_agent_aliases WHERE minute_email=$1', [email]))[0];

try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid $$;
    CREATE TABLE public.recruiters(id uuid PRIMARY KEY, role text);
    INSERT INTO public.recruiters VALUES ('${ADMIN}','admin'), ('${SUPERVISOR}','supervisor');
    CREATE FUNCTION public.is_recruiter_admin() RETURNS boolean LANGUAGE sql STABLE AS
      $$ SELECT EXISTS (SELECT 1 FROM public.recruiters r WHERE r.id = auth.uid() AND r.role = 'admin') $$;
    CREATE TABLE public.minute_credenciales(
      email_minute text PRIMARY KEY, clave_minute text NOT NULL, agente_nombre text,
      origen text NOT NULL DEFAULT 'eod', verificado boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE public."minute-orgs"(titulo text, org text, type text);
    INSERT INTO public."minute-orgs" VALUES ('Empowerlink','JFMVGH4C','empowerlink');
    CREATE TABLE public.eod_agent_aliases(
      minute_email text PRIMARY KEY, podio_agent text NOT NULL, note text,
      created_at timestamptz NOT NULL DEFAULT now(), empresa text, telefono text);
    INSERT INTO public.minute_credenciales(email_minute, clave_minute) VALUES
      ('ana@gmail.com','clave-ana'), ('sin@gmail.com','clave-sin'), ('auto@gmail.com','clave-auto');
    INSERT INTO public.eod_agent_aliases(minute_email, podio_agent, note) VALUES
      ('ana@gmail.com','Ana Perez','tipo: Correo de registro'),
      ('auto@gmail.com','Nombre Visible','aitrainer app');
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261230160000_minute_cuentas_relacionadas.sql', 'utf8'));

  assert.deepEqual(await registrar('Ana@gmail.com ', 'Pinto'), { email: 'ana+pinto@gmail.com', vinculada: true });
  assert.deepEqual(
    await rows("SELECT clave_minute, origen FROM public.minute_credenciales WHERE email_minute='ana+pinto@gmail.com'"),
    [{ clave_minute: 'clave-ana', origen: 'create-account:sufijo' }], 'reutiliza la clave guardada');
  assert.deepEqual(await alias('ana+pinto@gmail.com'), { podio_agent: 'Ana Perez', note: 'tipo: Relacionado' });

  await assert.rejects(registrar('nadie@gmail.com', 'x'), /no tiene credencial/);
  await assert.rejects(registrar('ana@gmail.com', 'a b'), /Sufijo inválido/);
  await assert.rejects(registrar('ana@gmail.com', 'x@y'), /Sufijo inválido/);

  // Sin nombre canonico no se inventa un vinculo; se completa al asignarlo.
  assert.equal((await registrar('sin@gmail.com', 'dos')).vinculada, false);
  assert.equal((await registrar('auto@gmail.com', 'dos')).vinculada, false, 'un alias automatico no es confiable');
  assert.equal(await alias('auto+dos@gmail.com'), undefined);
  await db.exec("INSERT INTO public.eod_agent_aliases(minute_email,podio_agent,note) VALUES ('sin@gmail.com','Sin Nombre','roster')");
  await db.exec("UPDATE public.eod_agent_aliases SET podio_agent='Auto Real', note='roster' WHERE minute_email='auto@gmail.com'");
  assert.equal((await alias('sin+dos@gmail.com')).podio_agent, 'Sin Nombre');
  assert.equal((await alias('auto+dos@gmail.com')).podio_agent, 'Auto Real');

  // Un vinculo confiable previo de la cuenta nueva no se pisa.
  await db.exec("INSERT INTO public.eod_agent_aliases(minute_email,podio_agent,note) VALUES ('ana+otra@gmail.com','Otra Persona','roster')");
  assert.equal((await registrar('ana@gmail.com', 'otra')).vinculada, false);
  assert.equal((await alias('ana+otra@gmail.com')).podio_agent, 'Otra Persona');

  await como(SUPERVISOR);
  await assert.rejects(rows('SELECT * FROM public.get_minute_relacionar()'), /Solo un administrador/);
  await assert.rejects(rows('SELECT public.minute_marcar_relacionado(gen_random_uuid())'), /Solo un administrador/);
  await como(ADMIN);
  const casos = await rows('SELECT * FROM public.get_minute_relacionar()');
  assert.equal(casos.length, 4);
  const ana = casos.find((c) => c.email_nuevo === 'ana+pinto@gmail.com');
  assert.equal(ana.org_titulo, 'Empowerlink');
  assert.equal(ana.podio_agent, 'Ana Perez');

  const antes = await rows('SELECT * FROM public.eod_agent_aliases ORDER BY minute_email');
  assert.deepEqual(await rows('SELECT public.minute_marcar_relacionado($1) AS ok', [ana.id]), [{ ok: true }]);
  assert.equal((await rows('SELECT * FROM public.get_minute_relacionar()')).length, 3, 'el caso sale de la lista');
  assert.deepEqual(await rows('SELECT * FROM public.eod_agent_aliases ORDER BY minute_email'), antes, 'marcar no cambia vinculos');
  await registrar('ana@gmail.com', 'pinto');
  assert.equal((await rows('SELECT * FROM public.get_minute_relacionar()')).length, 3, 'repetir no reabre un caso marcado');

  for (const rol of ['anon', 'authenticated']) {
    const [p] = await rows(`SELECT
      has_table_privilege('${rol}','public.minute_cuentas_relacionadas','select') tabla,
      has_function_privilege('${rol}','public.minute_registrar_cuenta_sufijo(text,text,text)','execute') registrar,
      has_function_privilege('${rol}','public.get_minute_relacionar()','execute') listar`);
    assert.deepEqual(p, { tabla: false, registrar: false, listar: rol === 'authenticated' });
  }
  console.log('PASS: cuentas de Minute con sufijo, vinculo automatico y control de Relacionar.');
} finally {
  await db.close();
}
