/**
 * Ejecuta SQL arbitrario contra el proyecto (Management API).
 * Uso: node scripts/_exec_sql.mjs "select 1"
 *      node scripts/_exec_sql.mjs --file ruta.sql
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env.split(/\r?\n/).find((l) => l.startsWith(k + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

const args = process.argv.slice(2);
const sql = args[0] === "--file" ? fs.readFileSync(args[1], "utf8") : args.join(" ");
if (!sql.trim()) {
  console.error("Falta el SQL");
  process.exit(1);
}

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await res.text();
console.log(res.ok ? txt : `HTTP ${res.status}: ${txt.slice(0, 1500)}`);
process.exit(res.ok ? 0 : 1);
