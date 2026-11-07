import { PGlite } from '@electric-sql/pglite';
const db = await PGlite.create();
try {
  await db.exec('CREATE TABLE public.recruiters (id uuid PRIMARY KEY, full_name text)');
  await db.exec('CREATE TABLE public.recruits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, phone_model text NOT NULL DEFAULT "unknown", recruiter_id uuid)');
  await db.exec('CREATE TABLE public.equipo_empowerlink (nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text, suppervisot_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), id uuid, estado text, fuente text, participante_id text, correo_institucional text)');
  console.log('Tables created');
  
  // Now apply migration
  const fs = await import('fs');
  const sql = fs.readFileSync('D:/crm byp solutions/supabase/migrations/20241008000001_equipo_empowerlink_pago_merge.sql', 'utf8');
  await db.exec(sql);
  console.log('Migration applied');
} catch(e) {
  console.log('Error:', e.message.split('\n')[0]);
}
await db.close().catch(() => {});