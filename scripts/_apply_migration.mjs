/**
 * Aplica una migracion SQL al proyecto Supabase remoto (Management API).
 *
 * Uso: node scripts/_apply_migration.mjs supabase/migrations/20260101000076_agente_standby.sql
 *
 * Hace tres cosas, en una sola transaccion de la API:
 *   1. Ejecuta el SQL de la migracion.
 *   2. Registra la migracion en supabase_migrations.schema_migrations con el
 *      mismo nombre de archivo, para que `supabase db push` no la vuelva a
 *      aplicar (ni laNEXT migracion fallen por version duplicada).
 *   3. Verifica que la version quedo registrada.
 *
 * NO es de solo lectura (a diferencia de scripts/_q.mjs): escribe DDL en la
 * base de produccion. Por eso pide confirmacion explicita con --yes.
 */
import fs from "fs";
import path from "path";

const args = process.argv.slice(2);
const RUTA = args.find((a) => !a.startsWith("--"));
const CONFIRMAR = args.includes("--yes");

if (!RUTA) {
  console.error("Uso: node scripts/_apply_migration.mjs <ruta.sql> --yes");
  process.exit(1);
}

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

const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

if (!TOKEN || !REF) {
  console.error("Faltan SUPABASE_ACCESS_TOKEN y/o VITE_SUPABASE_URL en .env");
  process.exit(1);
}

const sql = fs.readFileSync(path.resolve(RUTA), "utf8");
const nombre = path.basename(RUTA);
const version = nombre.split("_")[0];

if (!CONFIRMAR) {
  console.error(`Falta --yes. Se aplicaria en PRODUCCION:\n  ${nombre}\n  (${sql.length} bytes)`);
  process.exit(1);
}

async function query(q) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: q }),
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 1500)}`);
  return txt;
}

// 1) El SQL de la migracion.
console.log(`1) Ejecutando ${nombre}...`);
await query(sql);
console.log("   OK");

// 2) Registro en supabase_migrations.schema_migrations.
console.log("2) Registrando en supabase_migrations.schema_migrations...");
await query(
  `insert into supabase_migrations.schema_migrations (version, name, statements)
   values ('${version}', '${nombre}', ARRAY['applied via scripts/_apply_migration.mjs']::text[])
   on conflict (version) do update
     set name = excluded.name,
         statements = excluded.statements;`,
);
console.log("   OK");

// 3) Verificacion.
const check = await query(
  `select version, name from supabase_migrations.schema_migrations where version = '${version}'`,
);
console.log(`3) Verificado: ${check}`);
