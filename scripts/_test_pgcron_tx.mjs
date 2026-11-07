/**
 * Prueba el scheduling de pg_cron dentro de BEGIN/ROLLBACK (no persiste).
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env.split(/\r?\n/).find((l) => l.startsWith(k + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

const sql = `
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('byp_probar_autoasignacion', '7 * * * *',
       $$SELECT public.aplicar_auto_asignacion_comercios()$$) AS job_id;
SELECT jsonb_build_object(
  'jobs', (SELECT jsonb_agg(jsonb_build_object('jobid', jobid, 'schedule', schedule, 'command', command))
             FROM cron.job WHERE jobname = 'byp_probar_autoasignacion'),
  'runs_table', (SELECT to_regclass('cron.job_run_details') IS NOT NULL)
) AS resultado;
ROLLBACK;
`;

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await res.text();
console.log(res.ok ? txt : `HTTP ${res.status}: ${txt.slice(0, 1500)}`);
process.exit(res.ok ? 0 : 1);
