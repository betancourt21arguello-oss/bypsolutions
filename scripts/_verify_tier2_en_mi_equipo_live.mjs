/**
 * Verificacion en vivo de la migracion 20261103000008_tier2_en_mi_equipo.sql.
 *
 * Uso: node scripts/_verify_tier2_en_mi_equipo_live.mjs
 *
 * Requiere en .env: SUPABASE_ACCESS_TOKEN y VITE_SUPABASE_URL.
 */
import fs from "fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8").replace(/^\uFEFF/, "");
const readEnv = (key) =>
  envRaw
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${key}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const TOKEN = readEnv("SUPABASE_ACCESS_TOKEN");
const SUPABASE_URL = readEnv("VITE_SUPABASE_URL");
const PROJECT_REF = (SUPABASE_URL.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];

if (!TOKEN || !PROJECT_REF) {
  console.error("Faltan SUPABASE_ACCESS_TOKEN y/o VITE_SUPABASE_URL en .env");
  process.exit(1);
}

async function q(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 800)}`);
  return JSON.parse(text);
}

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const cols = await q(`
  SELECT p.proname, pg_get_function_result(p.oid) AS result
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('get_equipo','get_equipo_global','tier2_minute_credentials')
  ORDER BY p.proname
`);
const byName = Object.fromEntries(cols.map((r) => [r.proname, r.result]));
ok("get_equipo existe y expone tiene_minute", /tiene_minute/.test(byName.get_equipo || ""), byName.get_equipo);
ok("get_equipo_global existe y expone tiene_minute", /tiene_minute/.test(byName.get_equipo_global || ""), byName.get_equipo_global);
ok("get_equipo_global expone es_tier2", /es_tier2/.test(byName.get_equipo_global || ""), byName.get_equipo_global);
ok("tier2_minute_credentials existe", /jsonb/.test(byName.tier2_minute_credentials || ""), byName.tier2_minute_credentials);

const grants = await q(`
  SELECT r.rolname, p.proname, has_function_privilege(r.rolname, p.oid, 'EXECUTE') AS puede
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN (VALUES ('anon'),('authenticated')) AS r(rolname)
  WHERE n.nspname = 'public' AND p.proname = 'tier2_minute_credentials'
`);
const anon = grants.find((g) => g.rolname === "anon");
const auth = grants.find((g) => g.rolname === "authenticated");
ok("anon NO puede ejecutar tier2_minute_credentials", anon?.puede === false);
ok("authenticated SI puede ejecutar tier2_minute_credentials", auth?.puede === true);

const estado = await q(`
  SELECT
    count(*) FILTER (WHERE status='complete' AND aprobacion_status='aprobado')::int AS aprobados,
    count(*) FILTER (WHERE status='complete' AND aprobacion_status='aprobado' AND recruiter_id IS NOT NULL)::int AS con_reclutador,
    count(*) FILTER (WHERE status='complete' AND aprobacion_status='aprobado' AND m.equipo_tier2_id IS NOT NULL)::int AS con_minute
  FROM public.equipo_tier2 t
  LEFT JOIN public.minute_credentials m ON m.equipo_tier2_id = t.id
`);
const e = estado[0];
console.log(`INFO  Tier 2 aprobados=${e.aprobados}, con recruiter_id=${e.con_reclutador}, con credenciales Minute=${e.con_minute}`);
ok("todos los Tier 2 aprobados tienen reclutador asignado", e.aprobados === e.con_reclutador);

const muestra = await q(`
  SELECT t.full_name, t.email, t.recruiter_id, r.full_name AS reclutador,
         (m.equipo_tier2_id IS NOT NULL) AS tiene_minute
  FROM public.equipo_tier2 t
  LEFT JOIN public.recruiters r ON r.id = t.recruiter_id
  LEFT JOIN public.minute_credentials m ON m.equipo_tier2_id = t.id
  WHERE t.status='complete' AND t.aprobacion_status='aprobado'
  ORDER BY t.updated_at DESC
  LIMIT 5
`);
for (const row of muestra) {
  console.log(
    `INFO  ${row.full_name || row.email} · reclutador=${row.reclutador || row.recruiter_id} · minute=${row.tiene_minute}`
  );
}

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
