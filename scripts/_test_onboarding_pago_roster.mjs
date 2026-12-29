import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const lead = '00000000-0000-0000-0000-000000000001';
const supervisor = '00000000-0000-0000-0000-000000000010';
const other = '00000000-0000-0000-0000-000000000020';
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
    create table public.rooster_interno(email text unique, nombre text);
    create table public.onboarding_leads(id uuid primary key, email text, minute_email text, estado text, supervisor_id text);
    create table public.recruiters(id uuid primary key, role text);
    create table public.equipo_tier2(email text, binance_id text);
    create table public.equipo_empowerlink(email text, correo_institucional text, binance_id text);
    create function public.onboarding_es_equipo(uuid) returns boolean language sql stable as $$ select $1 is not null $$;
    insert into public.onboarding_leads values ('${lead}', 'contacto@example.com', 'Minute@example.com ', 'activo', '${supervisor}');
    insert into public.rooster_interno values ('contacto@example.com', 'Agente');
    insert into public.equipo_tier2 values ('contacto@example.com', '111111');
  `);
  await db.exec(readFileSync(new URL('../supabase/migrations/20261229030000_inicia_pago_roster.sql', import.meta.url), 'utf8'));
  const rpc = (mail, id = null) => db.query('select * from public.onboarding_pago_roster($1,$2)', [mail, id]);
  const badge = () => db.query('select * from public.onboarding_pagos_equipo()');
  await db.exec(`set app.user_id = '${supervisor}'`);
  assert.deepEqual((await rpc('contacto@example.com')).rows, []);
  assert.equal((await rpc('minute@example.com')).rows[0].binance_id, null);
  assert.deepEqual((await badge()).rows, [{ lead_id: lead, tiene_pago: false }]);
  await db.exec("insert into public.equipo_empowerlink values (null, 'minute@example.com', '222222')");
  assert.equal((await rpc('minute@example.com')).rows[0].binance_id, '222222');
  assert.equal((await badge()).rows[0].tiene_pago, true);
  await db.exec("insert into public.equipo_tier2 values ('minute@example.com', '333333')");
  assert.equal((await rpc('minute@example.com')).rows[0].binance_id, null);
  assert.equal((await badge()).rows[0].tiene_pago, false);
  assert.deepEqual((await db.query('select lead_id from public.onboarding_pagos_roster')).rows, []);
  await db.exec('set role service_role');
  assert.equal((await rpc('minute@example.com', '444444')).rows[0].binance_id, '444444');
  assert.equal((await rpc('minute@example.com', '555555')).rows[0].binance_id, '555555');
  assert.equal((await rpc('minute@example.com')).rows[0].binance_id, '555555');
  await db.exec('reset role; set role authenticated');
  assert.deepEqual((await badge()).rows, [{ lead_id: lead, tiene_pago: true }]);
  await assert.rejects(rpc('minute@example.com'), /permission denied/);
  await assert.rejects(db.query('select binance_id from public.onboarding_pagos_roster'), /permission denied/);
  await db.exec(`set app.user_id = '${other}'`);
  assert.deepEqual((await badge()).rows, []);
  await db.exec(`reset role; insert into public.onboarding_leads values ('${other}', 'otro@example.com', 'minute@example.com', 'revision', '${supervisor}')`);
  await assert.rejects(rpc('minute@example.com', '666666'), /más de un registro/);
  await db.exec(`delete from public.onboarding_leads where id = '${other}'; update public.onboarding_leads set estado = 'revision'`);
  assert.deepEqual((await rpc('minute@example.com', '666666')).rows, [{ activo: false, binance_id: null, updated_at: null }]);
  assert.deepEqual((await db.query('select roster_email, binance_id from public.onboarding_pagos_roster')).rows,
    [{ roster_email: 'contacto@example.com', binance_id: '555555' }]);
  console.log('PASS: pago del roster, permisos, datos legados, Mi equipo y estados de onboarding');
} finally {
  await db.close();
}
