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
  console.log("=== equipo_empowerlink: id NULL vs no NULL ===");
  console.log(await runQuery(`SELECT count(id) AS con_id, count(*) FILTER (WHERE id IS NULL) AS sin_id, count(*) AS total FROM equipo_empowerlink;`));

  console.log("\n=== Muestra: id en equipo_empowerlink existe en recruits? ===");
  console.log(await runQuery(`SELECT e.id, e.nombre, e.supervisor, e.suppervisot_id, r.recruiter_id, r.full_name AS recruit_nombre FROM equipo_empowerlink e LEFT JOIN public.recruits r ON e.id = r.id WHERE e.suppervisot_id IS NULL ORDER BY e.nombre LIMIT 30;`));

  console.log("\n=== recruits: recruiter_id NULL vs no NULL ===");
  console.log(await runQuery(`SELECT count(recruiter_id) AS con_recruiter, count(*) FILTER (WHERE recruiter_id IS NULL) AS sin_recruiter, count(*) AS total FROM public.recruits;`));
}

main().catch((e) => { console.error("Error:", e.message); process.exit(1); });
