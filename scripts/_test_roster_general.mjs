import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
      $$ SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid $$;
    CREATE TABLE public.recruiters(id uuid PRIMARY KEY, role text);
    CREATE TABLE public.roster_test_current(nombre text, email text, emails text[]);
    CREATE FUNCTION public.get_podio_equipo()
      RETURNS TABLE(nombre text, email text, emails text[])
      LANGUAGE sql STABLE AS $$ SELECT nombre,email,emails FROM public.roster_test_current $$;
    CREATE TABLE public.equipo_empowerlink(id uuid, nombre text, email text, correo_institucional text, updated_at timestamptz);
    CREATE TABLE public.equipo_ttai(id bigint, email text, nombre text, synced_at timestamptz, fecha date);
    CREATE TABLE public.ttai_contributors(email text PRIMARY KEY, nombre text, synced_at timestamptz);
    CREATE TABLE public.equipo_fieldmotion(id bigint, email text, nombre text, synced_at timestamptz, fecha date);
    CREATE TABLE public.onboarding_fieldmotion(id uuid, external_id text, email text, nombre text, estado text, updated_at timestamptz);
    CREATE TABLE public.contributor_fieldmotion(id uuid, nombre text, email text, updated_at timestamptz);
    CREATE TABLE public.recruits(id uuid, email text, minute_email text, full_name text, updated_at timestamptz);
    CREATE TABLE public.minute_credenciales(email_minute text, agente_nombre text, updated_at timestamptz);
    CREATE TABLE public.eod_minute_residencial(email_minute text, agente_nombre text, updated_at timestamptz);
    CREATE TABLE public.rooster_interno(email text, nombre text);
    CREATE TABLE public.eod_agent_aliases(
      minute_email text PRIMARY KEY, podio_agent text NOT NULL, note text,
      created_at timestamptz NOT NULL DEFAULT now(), empresa text, telefono text
    );
    INSERT INTO public.eod_agent_aliases(minute_email,podio_agent,note,created_at,empresa,telefono)
      VALUES ('Duplicate@Example.com','Old Alias','old',timestamptz '2026-12-18 10:00:00+00','Old Org','111'),
             (' duplicate@example.com ','Latest Alias','latest',timestamptz '2026-12-19 10:00:00+00','New Org','222');
  `);

  await db.exec(fs.readFileSync('supabase/migrations/20261220143927_roster_general.sql', 'utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/20261220200216_roster_resolve_email_alias_targets.sql', 'utf8'));
  await db.exec(fs.readFileSync('supabase/migrations/20261220200252_roster_resolve_email_alias_target_validation.sql', 'utf8'));
  const normalizedAliases = await db.query("SELECT minute_email,podio_agent,empresa,telefono FROM public.eod_agent_aliases WHERE lower(btrim(minute_email))='duplicate@example.com'");
  assert.deepEqual(normalizedAliases.rows, [{ minute_email: 'duplicate@example.com', podio_agent: 'Latest Alias', empresa: 'New Org', telefono: '222' }], 'legacy case variants collapse to the newest canonical link');
  await db.exec(`
    INSERT INTO public.roster_test_current VALUES
      ('Empowerlink Member', 'empowerlink@example.com', ARRAY['minute-existing@example.com']);
    INSERT INTO public.equipo_ttai VALUES
      (1, 'new-agent@gmail.com', 'TTAI Name', now(), DATE '2026-12-19');
    INSERT INTO public.ttai_contributors VALUES
      ('new-ttai-roster@example.com', 'TTAI Roster Only', now());
    INSERT INTO public.equipo_fieldmotion VALUES
      (1, 'new-agent-fm@gmail.com', 'FM Display Name', now(), DATE '2026-12-19'),
      (2, 'lookalike@example.com', 'Empowerlink Member', now(), DATE '2026-12-19');
    INSERT INTO public.onboarding_fieldmotion VALUES
      ('00000000-0000-0000-0000-000000000201', 'fm-1', 'fm-onboarding@example.com', 'FM Onboarding', 'invitado', now());
    INSERT INTO public.contributor_fieldmotion VALUES
      ('00000000-0000-0000-0000-000000000202', 'FM Contributor', 'fm-contributor@example.com', now());
    INSERT INTO public.equipo_ttai VALUES
      (2, 'same-name@example.com', 'FM Display Name', now(), DATE '2026-12-19');
    INSERT INTO public.eod_agent_aliases(minute_email,podio_agent,empresa,telefono)
      VALUES ('new-agent@gmail.com','Canonical External','Org A','555-0100'),
             ('new-agent-fm@gmail.com','Canonical External',NULL,NULL),
             ('canonical-target@example.com','Canonical External',NULL,NULL),
             ('florisanchz@gmail.com','Canonical External',NULL,NULL),
             ('minute-existing@example.com','Empowerlink Member',NULL,NULL);
    INSERT INTO public.recruits(id,email,full_name,updated_at)
      VALUES ('00000000-0000-0000-0000-000000000101','new-recruit@example.com','Recruit Candidate',now());
    INSERT INTO public.recruiters(id,role)
      VALUES ('00000000-0000-0000-0000-000000000001','admin');
  `);

  await db.exec(fs.readFileSync('supabase/migrations/20261220200348_florimelda_app_alias.sql', 'utf8'));
  const requestedAlias = await db.query("SELECT minute_email,podio_agent FROM public.eod_agent_aliases WHERE minute_email='florisanchz+sanchez@gmail.com'");
  assert.deepEqual(requestedAlias.rows, [{ minute_email: 'florisanchz+sanchez@gmail.com', podio_agent: 'Canonical External' }], 'the specific app alias is migrated to the exact existing canonical identity');

  const external = await db.query('SELECT * FROM public.get_podio_external_roster()');
  assert.equal(external.rows.length, 4, 'only explicit aliases collapse; TTAI roster-only accounts are included and identical names stay separate');
  assert.ok(external.rows.some((row) => row.email === 'new-ttai-roster@example.com'), 'the dedicated TTAI contributor roster is ingested');
  assert.ok(!external.rows.some((row) => ['fm-onboarding@example.com', 'fm-contributor@example.com'].includes(row.email)), 'private FieldMotion onboarding/contact records are not exposed by the public Podio roster RPC');
  const linked = external.rows.find((row) => row.nombre === 'Canonical External');
  assert.ok(linked, 'the manually mapped alias is canonicalized');
  assert.deepEqual(linked.emails.sort(), ['new-agent-fm@gmail.com', 'new-agent@gmail.com']);
  assert.ok(external.rows.some((row) => row.nombre.includes('[pendiente de vínculo') && row.email === 'lookalike@example.com'), 'matching display name alone must not merge an external account into EmpowerLink');
  assert.ok(external.rows.some((row) => row.nombre.includes('[pendiente de vínculo') && row.email === 'same-name@example.com'), 'same-name emails stay as separate pending identities');

  const view = await db.query("SELECT source,email,podio_agent FROM public.roster_general WHERE email='new-agent@gmail.com'");
  assert.ok(view.rows.some((row) => row.source === 'ttai' && row.podio_agent === 'Canonical External'));

  await assert.rejects(
    db.query("SELECT * FROM public.get_roster_general(NULL)"),
    /Solo un administrador/,
    'unauthenticated roster reads should be denied',
  );
  await db.query("SELECT set_config('app.current_user_id','00000000-0000-0000-0000-000000000001',false)");
  const adminRows = await db.query("SELECT * FROM public.get_roster_general('new-recruit@example.com')");
  assert.ok(adminRows.rows.some((row) => row.source === 'recruits'));
  const privateAdminRows = await db.query("SELECT * FROM public.get_roster_general('fm-onboarding@example.com')");
  assert.ok(privateAdminRows.rows.some((row) => row.source === 'fieldmotion_roster'), 'admin-only roster includes FieldMotion onboarding records');
  const privateContactRows = await db.query("SELECT * FROM public.get_roster_general('fm-contributor@example.com')");
  assert.ok(privateContactRows.rows.some((row) => row.source === 'fieldmotion_invite'), 'admin-only roster includes FieldMotion contributor invite contacts');

  const duplicateUpsert = await db.query(`SELECT * FROM public.roster_upsert_minute_alias(
    ' DUPLICATE@EXAMPLE.COM ','Updated Alias',NULL,NULL,NULL
  )`);
  assert.deepEqual(duplicateUpsert.rows, [{ minute_email: 'duplicate@example.com', podio_agent: 'Updated Alias' }]);
  const duplicateCount = await db.query("SELECT count(*)::int AS count FROM public.eod_agent_aliases WHERE lower(btrim(minute_email))='duplicate@example.com'");
  assert.equal(duplicateCount.rows[0].count, 1, 'case-insensitive save updates the existing relation without creating a duplicate');

  const resolvedEmailTarget = await db.query(`SELECT * FROM public.roster_upsert_minute_alias(
    'florisanchz+other@gmail.com','canonical-target@example.com',NULL,NULL,NULL
  )`);
  assert.deepEqual(resolvedEmailTarget.rows, [{ minute_email: 'florisanchz+other@gmail.com', podio_agent: 'Canonical External' }], 'an exact, already-linked target email resolves to its canonical agent instead of being stored as a name');
  const storedEmailTarget = await db.query("SELECT podio_agent FROM public.eod_agent_aliases WHERE minute_email='florisanchz+other@gmail.com'");
  assert.deepEqual(storedEmailTarget.rows, [{ podio_agent: 'Canonical External' }]);
  await assert.rejects(
    db.query("SELECT * FROM public.roster_upsert_minute_alias('unknown-source@example.com','not-linked@example.com',NULL,NULL,NULL)"),
    /correo de destino no tiene un vínculo canónico/,
    'unknown target emails are rejected instead of becoming broken identity names',
  );

  await db.query(`SELECT * FROM public.roster_upsert_minute_alias(
    'new-agent@gmail.com','Canonical Updated',NULL,NULL,NULL
  )`);
  const preserved = await db.query("SELECT podio_agent,empresa,telefono FROM public.eod_agent_aliases WHERE minute_email='new-agent@gmail.com'");
  assert.deepEqual(preserved.rows[0], { podio_agent: 'Canonical Updated', empresa: 'Org A', telefono: '555-0100' });

  await db.query(`SELECT public.minute_app_sessions_sync('worker@example.com', $1::jsonb)`, [JSON.stringify([
    { id: 'minute-1', recorded_at: '2026-12-19T18:00:00Z', recorded_date: '2026-12-19', task: 'Safe session', workplace: 'Org', organization: 'EmpowerLink', duration_seconds: 3600, videos: 2, status: 'approved', raw: { token: 'never stored' } },
  ])]);
  const cached = await db.query("SELECT * FROM public.minute_app_sessions_read('worker@example.com','2026-12')");
  assert.equal(cached.rows.length, 1);
  assert.equal(cached.rows[0].task, 'Safe session');
  assert.equal(cached.rows[0].status, 'approved');
  assert.equal(Object.hasOwn(cached.rows[0], 'raw'), false);
  const isolated = await db.query("SELECT * FROM public.minute_app_sessions_read('other@example.com','2026-12')");
  assert.equal(isolated.rows.length, 0, 'session history is scoped to the authenticated Minute email');

  await db.exec(fs.readFileSync('supabase/migrations/20261230150000_fix_minute_app_sessions.sql', 'utf8'));
  const row = { id: 'minute-1', recorded_at: '2026-12-19T18:00:00Z', recorded_date: '2026-12-19', task: 'Safe session', workplace: 'Org', organization: 'EmpowerLink', duration_seconds: 3600, videos: 2, status: 'approved' };
  const sync = async (rows, email = 'worker@example.com') =>
    (await db.query('SELECT public.minute_app_sessions_sync($1, $2::jsonb) AS n', [email, JSON.stringify(rows)])).rows[0].n;
  const read = async (email = 'worker@example.com') =>
    (await db.query("SELECT * FROM public.minute_app_sessions_read($1,'2026-12')", [email])).rows;
  assert.equal(await sync([row]), 0, 'identical rows are not rewritten');
  assert.equal(await sync([{ ...row, status: 'rejected' }, { ...row, id: 'minute-2' }]), 2, 'changed and new rows are written');
  assert.deepEqual((await read()).map((r) => r.status).sort(), ['approved', 'rejected']);
  await db.query("UPDATE public.app_minute_sessions SET synced_at = now() - interval '2 hours' WHERE minute_session_id='minute-2'");
  assert.equal(await sync([{ ...row, id: 'minute-2' }]), 1, 'synced_at is refreshed after one hour');
  assert.equal(await sync([row], 'worker+tag@example.com'), 1, 'plus-tagged accounts are accepted');
  await assert.rejects(sync([row], 'worker@example'), /Correo inválido/);
  await db.query("SELECT set_config('app.current_user_id','00000000-0000-0000-0000-000000000099',false)");
  await assert.rejects(read(), /Solo el equipo/, 'a signed-up user outside the team cannot read sessions');
  await db.query("SELECT set_config('app.current_user_id','',false)");
  assert.equal((await read()).length, 2, 'the app backend (service_role, no auth.uid) can read');

  await db.query("INSERT INTO public.eod_agent_aliases(minute_email,podio_agent) VALUES ('andreareverol1985@gmail.com','Andrea Test')");
  await db.exec(fs.readFileSync('supabase/migrations/20261230150100_vincular_andrea_reverol_correos.sql', 'utf8'));
  const andrea = await db.query("SELECT podio_agent FROM public.eod_agent_aliases WHERE minute_email='andreareverol1985+belen@gmail.com'");
  assert.deepEqual(andrea.rows, [{ podio_agent: 'Andrea Test' }], 'the linked account shares the canonical agent');

  await db.query("INSERT INTO public.eod_agent_aliases(minute_email,podio_agent,note) VALUES ('richardandrade330@gmail.com','Richard Test','tipo: Correo de registro')");
  await db.exec(fs.readFileSync('supabase/migrations/20261230150200_vincular_richard_andrade_correos.sql', 'utf8'));
  const richard = await db.query("SELECT podio_agent,note FROM public.eod_agent_aliases WHERE minute_email='richardandrade330+pinto@gmail.com'");
  assert.deepEqual(richard.rows, [{ podio_agent: 'Richard Test', note: 'tipo: Relacionado' }], 'the plus-tagged Richard account joins his existing identity');
  console.log('PASS: live roster, explicit identity matching, admin-only editing, and private session snapshot persistence.');
} finally {
  await db.close();
}
