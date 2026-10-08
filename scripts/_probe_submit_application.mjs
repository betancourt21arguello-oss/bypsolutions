/**
 * Sonda de solo-lectura contra el proyecto Supabase en produccion.
 *
 * Responde, antes de tocar nada:
 *   1. ¿Existen las columnas daily_checkin_* y step8_* en public.recruits?
 *   2. ¿La 00059 esta registrada en supabase_migrations.schema_migrations?
 *   3. ¿El cuerpo actual de public.submit_application ya menciona esas columnas?
 *
 * Es la verificacion previa a la migracion 00066: si la funcion en produccion
 * difiere de la 00059 local, reescribirla a ciegas romperia inserts reales.
 *
 * Uso: node scripts/_probe_submit_application.mjs
 * Requiere en .env: SUPABASE_ACCESS_TOKEN y VITE_SUPABASE_URL.
 */
import fs from "fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8").replace(/^\uFEFF/, "");
const envLines = envRaw.split(/\r?\n/);
const readEnv = (key) =>
  envLines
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
  console.error("Faltan SUPABASE_ACCESS_TOKEN y/o VITE_SUPABASE_URL en .env.");
  process.exit(1);
}

const API = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;

async function q(query) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Management API HTTP ${res.status}: ${text.slice(0, 500)}`);
  return JSON.parse(text);
}

const columnas = await q(`
  select column_name, data_type, is_nullable, column_default
    from information_schema.columns
   where table_schema = 'public'
     and table_name = 'recruits'
     and (column_name like 'step8\\_%' or column_name like 'daily_checkin%')
   order by column_name;
`);
console.log("=== Columnas step8_*/daily_checkin* en public.recruits ===");
console.log(columnas.length ? columnas : "(ninguna)");

const registro = await q(`
  select version, name from supabase_migrations.schema_migrations
   where version in ('20240101000059', '20240101000066')
   order by version;
`);
console.log("\n=== Historial (00059 / 00066) ===");
console.log(registro.length ? registro : "(ninguno registrado)");

const [fn] = await q(`
  select pg_get_functiondef('public.submit_application(jsonb)'::regprocedure) as def;
`);
if (!fn) {
  console.log("\n=== submit_application: NO EXISTE en produccion ===");
} else {
  const def = String(fn.def);
  console.log("\n=== submit_application: resumen del cuerpo ===");
  console.log(`largo: ${def.length} caracteres`);
  console.log(`menciona daily_checkin_accepted: ${def.includes("daily_checkin_accepted")}`);
  console.log(`menciona step8_like_rating:      ${def.includes("step8_like_rating")}`);
  console.log(`menciona step8_info_viewed:      ${def.includes("step8_info_viewed")}`);
  console.log(`menciona refer_id:               ${def.includes("refer_id")}`);
  console.log(`menciona empowerlink_registration_org: ${def.includes("empowerlink_registration_org")}`);

  // Vuelca el cuerpo completo para poder compararlo con la 00059 local
  // antes de reescribir la funcion (patron de la 00048: el cuerpo en
  // produccion puede haberse desviado del local).
  const out = new URL("../.submit_application.prod.sql", import.meta.url);
  fs.writeFileSync(out, def);
  console.log(`\nCuerpo completo volcado a ${out.pathname}`);
}
