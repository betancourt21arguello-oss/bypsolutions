/**
 * Aplica migraciones SQL sueltas contra el proyecto remoto de Supabase usando la
 * Management API, sin depender de `supabase db push`.
 *
 * ¿Por qué? El historial remoto de `supabase_migrations.schema_migrations` está
 * desincronizado con `supabase/migrations/`, así que `supabase db push` intenta
 * re-aplicar migraciones ya existentes. Este script ejecuta SOLO el archivo que
 * se le indique y luego registra su versión para que el historial no crezca más
 * de lo necesario.
 *
 * Uso:
 *   node scripts/apply-migration.mjs supabase/migrations/20240101000042_create_agentes_activos_bpo.sql
 *   node scripts/apply-migration.mjs --list
 *
 * Requiere en .env: SUPABASE_ACCESS_TOKEN y VITE_SUPABASE_URL (de ahí sale el ref).
 */
import fs from "fs";

const envPath = new URL("../.env", import.meta.url);
const envRaw = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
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

const args = process.argv.slice(2);

if (!TOKEN || !PROJECT_REF) {
  console.error(
    "Faltan SUPABASE_ACCESS_TOKEN y/o VITE_SUPABASE_URL en .env (no se pudo derivar el project ref)."
  );
  process.exit(1);
}

const API = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;

async function runQuery(query) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Management API HTTP ${res.status}: ${text.slice(0, 800)}`);
  }
  return text;
}

async function main() {
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log(
      "Uso: node scripts/apply-migration.mjs <ruta-de-la-migracion.sql>\n" +
        "     node scripts/apply-migration.mjs --list"
    );
    return;
  }

  if (args[0] === "--list") {
    const out = await runQuery(
      "select version, name from supabase_migrations.schema_migrations order by version"
    );
    console.log(out);
    return;
  }

  for (const rel of args) {
    const file = rel.startsWith("/") || /^[A-Za-z]:/.test(rel) ? rel : rel;
    if (!fs.existsSync(file)) {
      console.error(`No existe el archivo: ${file}`);
      process.exitCode = 1;
      continue;
    }
    const sql = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
    const base = file.replace(/\\/g, "/").split("/").pop();
    const version = base.split("_")[0];
    const name = base.replace(/\.sql$/i, "");

    console.log(`→ Aplicando ${base} (${sql.length} bytes)…`);
    await runQuery(sql);
    console.log(`  ✔ SQL aplicado`);

    try {
      await runQuery(
        `insert into supabase_migrations.schema_migrations (version, name)
         values ('${version}', '${name.replace(/'/g, "''")}')
         on conflict (version) do nothing;`
      );
      console.log(`  ✔ Versión ${version} registrada`);
    } catch (e) {
      console.warn(`  ⚠ No se pudo registrar la versión (el SQL sí se aplicó): ${e.message}`);
    }
  }
}

main().catch((e) => {
  console.error("Error:", e.message);
  process.exit(1);
});
