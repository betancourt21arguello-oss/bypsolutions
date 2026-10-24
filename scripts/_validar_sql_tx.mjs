/**
 * VALIDACION DE SINTAXIS SIN PERSISTIR.
 * Envuelve el SQL en BEGIN/ROLLBACK: si el motor lo acepta, no queda nada.
 * Uso: node scripts/_validar_sql_tx.mjs supabase/migrations/archivo.sql [...]
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env.split(/\r?\n/).find((l) => l.startsWith(k + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

let failed = false;

// Con --juntos se validan todos los archivos en UNA sola transaccion, para que
// las migraciones que dependen de objetos creados en la anterior (p.ej.
// _byp_norm2) resuelvan igual que en un apply real. Siempre termina en ROLLBACK.
if (process.argv.includes("--juntos")) {
  const files = process.argv.slice(2).filter((a) => a !== "--juntos");
  const sql = files.map((f) => `-- >>> ${f}\n` + fs.readFileSync(f, "utf8")).join("\n\n");
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: `BEGIN;\n${sql}\nROLLBACK;` }),
  });
  const txt = await res.text();
  if (res.ok) {
    console.log(`OK  ${files.length} archivos en una transaccion (rollback aplicado)`);
    if (txt && txt !== "[]") console.log("    resultado:", txt.slice(0, 600));
    process.exit(0);
  }
  console.log("FAIL (transaccion conjunta)");
  console.log("    " + txt.slice(0, 1500));
  process.exit(1);
}

for (const file of process.argv.slice(2)) {
  const sql = fs.readFileSync(file, "utf8");
  const body = `BEGIN;\n${sql}\nROLLBACK;`;
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: body }),
  });
  const txt = await res.text();
  if (res.ok) {
    console.log(`OK  ${file}  (rollback aplicado)`);
    if (txt && txt !== "[]") console.log("    resultado:", txt.slice(0, 400));
  } else {
    failed = true;
    console.log(`FAIL ${file}`);
    console.log("    " + txt.slice(0, 1200));
  }
}
process.exit(failed ? 1 : 0);
