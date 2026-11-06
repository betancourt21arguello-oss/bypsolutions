import { PGlite } from '@electric-sql/pglite';
const db = await PGlite.create();
try {
  await db.exec(`
  CREATE TABLE public.equipo_empowerlink (
    nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text,
    suppervisot_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
    id uuid, estado text, fuente text, participante_id text, correo_institucional text
  );
  `);
  console.log('Table created');
  const t = await db.query(`SELECT 1 FROM information_schema.tables WHERE table_name='equipo_empowerlink'`);
  console.log('Table exists:', t.rows[0]);
} catch(e) {
  console.log('Error:', e.message.split('\n')[0]);
}
await db.close().catch(() => {});