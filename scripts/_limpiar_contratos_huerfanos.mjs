/**
 * Borra del bucket `headmount_contracts` los objetos que NO estan referenciados
 * por ninguna fila de `recruit_headmount_contracts`.
 *
 * POR QUE EXISTE
 * --------------
 * Los scripts de sondeo y de verificacion suben objetos de prueba y los borran
 * al terminar, pero un `remove` puede fallar (red, un proceso muerto a mitad) y
 * entonces el objeto se queda. En un bucket que guarda documentos firmados, un
 * archivo huerfano es ruido que nadie va a revisar nunca, asi que este script
 * los quita.
 *
 * NO borra nada que este referenciado: la comprobacion es contra las dos rutas
 * que guarda la tabla (`signature_path` y `pdf_path`). Un archivo con su fila
 * intacta -un contrato que un candidato firmo de verdad- nunca se toca.
 *
 * Uso: node scripts/_limpiar_contratos_huerfanos.mjs [--dry-run]
 */
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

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

const admin = createClient(
  g("VITE_SUPABASE_URL"),
  g("SUPABASE_SERVICE_ROLE_KEY") || g("SUPABASE_SECRET_KEY")
);
const BUCKET = "headmount_contracts";
const DRY_RUN = process.argv.includes("--dry-run");

// Las dos rutas que la tabla guarda. Un objeto esta vivo si aparece en alguna.
const { data: filas, error: errFilas } = await admin
  .from("recruit_headmount_contracts")
  .select("signature_path, pdf_path");
if (errFilas) {
  console.error("No se pudieron leer los contratos:", errFilas.message);
  process.exit(1);
}
const referenciados = new Set(
  filas.flatMap((f) => [f.signature_path, f.pdf_path]).filter(Boolean)
);

// El listado de Storage es por carpetas, asi que se recorre en profundidad.
async function listarPrefijo(prefijo) {
  const { data, error } = await admin.storage.from(BUCKET).list(prefijo, { limit: 1000 });
  if (error) throw error;
  const salida = [];
  for (const o of data ?? []) {
    const ruta = prefijo ? `${prefijo}/${o.name}` : o.name;
    // `id === null` marca una "carpeta" en la API de Storage.
    if (o.id === null) salida.push(...(await listarPrefijo(ruta)));
    else salida.push(ruta);
  }
  return salida;
}

const todos = await listarPrefijo("");
const huerfanos = todos.filter((ruta) => !referenciados.has(ruta));

console.log(`objetos en el bucket : ${todos.length}`);
console.log(`referenciados por fila: ${referenciados.size}`);
console.log(`huerfanos            : ${huerfanos.length}`);
for (const h of huerfanos) console.log(`  - ${h}`);

if (!huerfanos.length) {
  console.log("\nNada que limpiar.");
  process.exit(0);
}
if (DRY_RUN) {
  console.log("\n(--dry-run: no se borro nada)");
  process.exit(0);
}

const { error } = await admin.storage.from(BUCKET).remove(huerfanos);
if (error) {
  console.error("\nFALLO al borrar:", error.message);
  process.exit(1);
}
console.log(`\nBorrados ${huerfanos.length} objeto(s) huerfano(s).`);
