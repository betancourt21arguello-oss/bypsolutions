import { PGlite } from '@electric-sql/pglite';
const db = await PGlite.create();
try {
  await db.exec('CREATE TABLE public.recruiters (id uuid PRIMARY KEY, full_name text)');
  await db.exec('CREATE TABLE public.recruits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, phone_model text NOT NULL DEFAULT "unknown", recruiter_id uuid)');
  await db.exec('CREATE TABLE public.equipo_empowerlink (nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text, suppervisot_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), id uuid, estado text, fuente text, participante_id text, correo_institucional text)');
  console.log('Tables created');
  
  // Test gen_random_uuid
  const r = await db.query('SELECT gen_random_uuid()');
  console.log('gen_random_uuid:', r.rows[0]);
  
  // Create function without gen_random_uuid
  await db.exec(`
    CREATE OR REPLACE FUNCTION public.gen_payment_token()
    RETURNS text
    LANGUAGE sql
    VOLATILE
    AS $fn$
      SELECT md5(random()::text || clock_timestamp()::text)
          || md5(random()::text || clock_timestamp()::text)
    $fn$;
  `);
  console.log('Function created');
  
  // Test function
  const r2 = await db.query('SELECT public.gen_payment_token()');
  console.log('Function test:', r2.rows[0]);
  
} catch(e) {
  console.log('Error:', e.message.split('\n')[0]);
}
await db.close().catch(() => {});