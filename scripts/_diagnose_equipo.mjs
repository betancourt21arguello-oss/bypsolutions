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
const API = `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`;

async function runQuery(query) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 1200)}`);
  }
  return text;
}

async function main() {
  console.log("=== 1) Recruiters que coincidan con dani ===");
  console.log(await runQuery(`SELECT id, full_name, email FROM recruiters WHERE email ILIKE '%dani%' OR full_name ILIKE '%dani%' LIMIT 20;`));

  console.log("\n=== 2) Equipo con supervisor que contenga 'dani' ===");
  console.log(await runQuery(`SELECT nombre, supervisor, suppervisot_id, estado, origen FROM equipo_empowerlink WHERE supervisor ILIKE '%dani%' ORDER BY nombre LIMIT 40;`));

  console.log("\n=== 3) Filas con suppervisot_id NULL ===");
  console.log(await runQuery(`SELECT count(*) AS null_sup FROM equipo_empowerlink WHERE suppervisot_id IS NULL;`));

  console.log("\n=== 4) Muestra de filas con supervisor y suppervisot_id ===");
  console.log(await runQuery(`SELECT nombre, supervisor, suppervisot_id FROM equipo_empowerlink WHERE suppervisot_id IS NOT NULL LIMIT 20;`));

  console.log("\n=== 5) Distinct supervisors con su suppervisot_id (muestra) ===");
  console.log(await runQuery(`SELECT supervisor, suppervisot_id, count(*) FROM equipo_empowerlink GROUP BY supervisor, suppervisot_id ORDER BY count(*) DESC LIMIT 40;`));
}

main().catch((e) => { console.error("Error:", e.message); process.exit(1); });
