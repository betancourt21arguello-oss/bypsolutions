
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '../.env' });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  console.log('Checking existing podio_roster_links entries for Francis Esther Leo Rodríguez...');
  const { data: existing, error: existingErr } = await supabase
    .from('podio_roster_links')
    .select('*')
    .eq('podio_agent', 'Francis Esther Leo Rodríguez');

  if (existingErr) {
    console.error('Error querying existing entries:', existingErr);
    process.exit(1);
  }

  if (existing.length > 0) {
    console.log('Found existing entries, deleting them first:', existing.map(e => e.id));
    const { error: deleteErr } = await supabase
      .from('podio_roster_links')
      .delete()
      .eq('podio_agent', 'Francis Esther Leo Rodríguez');

    if (deleteErr) {
      console.error('Error deleting existing entries:', deleteErr);
      process.exit(1);
    }
  }

  console.log('Inserting new podio_roster_links entry...');
  const { error: insertErr } = await supabase.from('podio_roster_links').insert([
    {
      podio_agent: 'Francis Esther Leo Rodríguez',
      podio_url: 'https://bypsolutionsbpo.com/aitrainer/podio/?noviembre2026=&agente=Francis+Esther+Leo+Rodr%C3%ADguez',
      primary_email: 'francisleor@gmail.com',
      other_emails: JSON.stringify([
        'stefanycontrerasal@gmail.com',
        'francisleor@hotmail.com',
      ]),
      tier: 2,
    },
  ]);

  if (insertErr) {
    console.error('Error inserting podio roster link:', insertErr);
    process.exit(1);
  }

  console.log('Successfully inserted podio_roster_links entry for Francis Esther Leo Rodríguez');

  console.log('Creating equipo_tier2_daily table...');
  try {
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS public.equipo_tier2_daily (
        id bigserial not null,
        email text not null,
        nombre text null,
        fecha date not null,
        submitted_hours numeric(8, 2) null,
        approved_hours numeric(8, 2) null,
        residential_approved_hours numeric(8, 2) null,
        commercial_approved_hours numeric(8, 2) null,
        cumulative_uploaded_hours numeric(8, 2) null,
        cumulative_accepted_hours numeric(8, 2) null,
        residential_accepted_hours numeric(8, 2) null,
        commercial_accepted_hours numeric(8, 2) null,
        pending_hours numeric(8, 2) null,
        rejected_hours numeric(8, 2) null,
        uploads integer null,
        history_since date null,
        synced_at timestamp with time zone not null default now(),
        constraint equipo_tier2_daily_pkey primary key (id)
      ) TABLESPACE pg_default;

      CREATE UNIQUE INDEX IF NOT exists equipo_tier2_daily_email_fecha_key on public.equipo_tier2_daily using btree (email, fecha) TABLESPACE pg_default;

      CREATE INDEX IF NOT exists equipo_tier2_daily_email_idx on public.equipo_tier2_daily using btree (email) TABLESPACE pg_default;

      CREATE INDEX IF NOT exists equipo_tier2_daily_fecha_idx on public.equipo_tier2_daily using btree (fecha desc) TABLESPACE pg_default;
    `;

    const { error: tableErr } = await supabase.rpc('execute_sql', { sql: createTableSql });
    if (tableErr) {
      console.error('Error creating table via RPC:', tableErr);
    } else {
      console.log('Successfully created equipo_tier2_daily table');
    }
  } catch (e) {
    console.warn('Table creation via RPC not available, create it manually in Supabase SQL Editor using the provided SQL');
  }

  console.log('All tasks completed successfully!');
  process.exit(0);
}

main().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
