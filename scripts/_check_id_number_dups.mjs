/**
 * Comprueba si se puede agregar el indice unico sobre recruits.id_number que
 * necesita create_recruit_initial (para su ON CONFLICT).
 *
 * Postgres permite varios NULL en una columna UNIQUE, asi que solo importan los
 * valores repetidos que no sean nulos. Si hay duplicados, el indice NO se puede
 * crear y create_recruit_initial tiene que resolverse sin el.
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(k + "="))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const U = g("VITE_SUPABASE_URL");
const SVC = g("SUPABASE_SERVICE_ROLE_KEY");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = "gqairkxdsezjodrlvsue";

async function sql(query) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status}: ${t.slice(0, 400)}`);
  return JSON.parse(t);
}

const dups = await sql(`
  SELECT id_number, count(*) AS n
  FROM public.recruits
  WHERE id_number IS NOT NULL AND btrim(id_number) <> ''
  GROUP BY id_number
  HAVING count(*) > 1
  ORDER BY n DESC
  LIMIT 20;
`);
console.log("cedulas repetidas:", Array.isArray(dups) ? dups.length : JSON.stringify(dups));
if (Array.isArray(dups) && dups.length) console.log(JSON.stringify(dups, null, 2));

const total = await sql(`
  SELECT
    count(*) AS total,
    count(id_number) AS con_cedula,
    count(*) FILTER (WHERE id_number IS NULL OR btrim(id_number) = '') AS sin_cedula
  FROM public.recruits;
`);
console.log("totales:", JSON.stringify(Array.isArray(total) ? total[0] : total));

const idx = await sql(`
  SELECT indexname, indexdef FROM pg_indexes
  WHERE schemaname = 'public' AND tablename = 'recruits'
    AND (indexdef ILIKE '%UNIQUE%' OR indexdef ILIKE '%id_number%');
`);
console.log("indices en recruits:", JSON.stringify(Array.isArray(idx) ? idx : [], null, 2));

// Muestra de formatos de id_number para decidir el formato canonico V-12345678
const muestra = await sql(`
  SELECT id_number FROM public.recruits
  WHERE id_number IS NOT NULL AND btrim(id_number) <> ''
  ORDER BY created_at DESC NULLS LAST
  LIMIT 12;
`);
console.log("muestra id_number:", JSON.stringify(Array.isArray(muestra) ? muestra : []));

const cols = await sql(`
  SELECT column_name, data_type, is_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'recruits'
    AND column_name IN (
      'id_number','email','recruiter_id','empowerlink_registration_status',
      'empowerlink_registration_started_at','empowerlink_registration_attempts',
      'empowerlink_registration_error','empowerlink_registration_org',
      'empowerlink_account_created_at','empowerlink_email_sent_at','updated_at','created_at'
    )
  ORDER BY column_name;
`);
console.log("columnas relevantes:", JSON.stringify(Array.isArray(cols) ? cols : [], null, 2));
