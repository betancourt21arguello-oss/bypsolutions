/**
 * Aplica una migracion por la via SQL directa (endpoint /rest/v1/rpc/exec_sql
 * o el metodo equivalente segun el proyecto). Sirve cuando `supabase db push`
 * no puede usarse porque el historial de migraciones remoto no coincide con el
 * local: eso no impide aplicar el DDL, solo confunde al cliente de migraciones.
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
const K = g("SUPABASE_SERVICE_ROLE_KEY");
const H = { apikey: K, Authorization: `Bearer ${K}`, "Content-Type": "application/json" };

const ruta = process.argv[2];
if (!ruta) {
  console.error("Uso: node _aplicar_sql.mjs <archivo.sql>");
  process.exit(1);
}
const sql = fs.readFileSync(ruta, "utf8").replace(/^\uFEFF/, "");

// Se trocea por los separadores de seccion para poder ubicar un fallo.
const trozos = sql
  .split(/^-- -{10,}\s*$/m)
  .map((t) => t.trim())
  .filter(Boolean);

console.log(`${ruta}: ${trozos.length} seccion(es)`);
for (let i = 0; i < trozos.length; i++) {
  const r = await fetch(`${U}/rest/v1/rpc/exec_sql`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ sql: trozos[i] }),
  });
  const txt = await r.text();
  const titulo = (trozos[i].match(/^--\s*\d+\)\s*(.+)$/m) || [, "?"])[1];
  if (r.ok) console.log(`  [${i + 1}] OK  ${titulo.slice(0, 55)}`);
  else console.log(`  [${i + 1}] FALLA ${titulo.slice(0, 45)}: ${txt.slice(0, 220)}`);
}

