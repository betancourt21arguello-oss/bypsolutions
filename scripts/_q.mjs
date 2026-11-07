/**
 * Consulta SQL de SOLO LECTURA contra el proyecto remoto (Management API).
 * Rechaza cualquier sentencia que no sea SELECT/WITH/SHOW.
 *
 * Uso: node scripts/_q.mjs "select 1"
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

const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];
const sql = process.argv[2] || "";

if (!/^\s*(select|with|show)\b/i.test(sql)) {
  console.error("Solo lectura: debe empezar por SELECT/WITH/SHOW");
  process.exit(1);
}
const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await res.text();
console.log(res.ok ? txt : `HTTP ${res.status}: ${txt.slice(0, 900)}`);
