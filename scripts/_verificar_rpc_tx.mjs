/**
 * Corre migraciones + una consulta de verificacion dentro de BEGIN/ROLLBACK y
 * muestra el resultado de la consulta. No persiste nada.
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env.split(/\r?\n/).find((l) => l.startsWith(k + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

const migs = [
  "supabase/migrations/20261024000001_autoasignacion_comercios.sql",
  "supabase/migrations/20261024000002_podio_empresas_rpc_bonos.sql",
];

const checks = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));

const sql =
  "BEGIN;\n" +
  migs.map((f) => fs.readFileSync(f, "utf8")).join("\n\n") +
  "\n\n" + checks.map((c, i) => `-- CHECK ${i + 1}: ${c.nombre}\nselect json_agg(row_to_json(x)) from (${c.sql}) x;`).join("\n") +
  "\nROLLBACK;";

const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await res.text();
console.log(res.ok ? txt : `HTTP ${res.status}: ${txt.slice(0, 2000)}`);
process.exit(res.ok ? 0 : 1);
