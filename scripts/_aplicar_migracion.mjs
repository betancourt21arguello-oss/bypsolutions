/**
 * Aplica una migracion en produccion via Management API.
 *
 * POR QUE NO `supabase db push`:
 *   El historial remoto esta desfasado de la realidad. Verificado: la columna
 *   `disqualified` de `formulario-aitrainer` ya existe (la crea la 00031, que la
 *   tabla marca como pendiente) y `_byp_norm` ya existe (la crea la 00032,
 *   tambien pendiente). Re-aplicar esas migraciones sobre un esquema que ya
 *   las tiene es justamente lo que rompe produccion.
 *
 *   Aparte hay 3 pares de archivos con la MISMA version (00010, 00031, 00032) y
 *   eso hace que `db push` falle con duplicate key en schema_migrations_pkey
 *   antes de llegar a la 00053.
 *
 *   La Management API ejecuta el DDL exacto que se le pase, sin tocar el
 *   historial de migraciones. Por eso es la via correcta para aplicar solo la
 *   00053 sin arriesgar las demas.
 *
 * Uso: node scripts/_aplicar_migracion.mjs [archivo.sql]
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
const REF = "gqairkxdsezjodrlvsue";

if (!TOKEN) {
  console.error("Falta SUPABASE_ACCESS_TOKEN en .env");
  process.exit(1);
}

const ruta = process.argv[2] || "supabase/migrations/20240101000053_pagos_supervisores.sql";
const sql = fs.readFileSync(ruta, "utf8").replace(/^\uFEFF/, "");

const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const txt = await r.text();

if (!r.ok) {
  console.error("FALLO al aplicar:", r.status);
  console.error(txt.slice(0, 1500));
  process.exit(1);
}
console.log("Migracion aplicada OK:", ruta);
console.log(txt.slice(0, 300));
