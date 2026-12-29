/**
 * Copia out/ a dist/<sub> sin abortar por archivos bloqueados.
 *
 * En Windows el antivirus puede mantener abiertos archivos de dist/ justo
 * después del build; rmSync/cpSync fallan con EPERM y el build de la raíz se
 * corta. Aquí se intenta borrar la carpeta; si no se puede, se sobrescriben los
 * archivos uno a uno y los bloqueados se omiten con aviso (su contenido ya
 * es el de la versión anterior).
 *
 * Uso: node scripts/copy-out.mjs <subcarpeta-en-dist>
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "fs";
import { join, resolve } from "path";

const sub = process.argv[2];
if (!sub) {
  console.error("copy-out: falta la subcarpeta de destino");
  process.exit(1);
}

const src = resolve("out");
const target = resolve("..", "..", "dist", sub);

if (!existsSync(src)) {
  console.error("copy-out: no existe out/");
  process.exit(1);
}

try {
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
} catch (err) {
  console.warn(`copy-out: no se pudo limpiar ${target} (${err.code}); se sobrescribe.`);
}

let omitidos = [];

function copiar(origen, destino) {
  mkdirSync(destino, { recursive: true });
  for (const nombre of readdirSync(origen)) {
    const from = join(origen, nombre);
    const to = join(destino, nombre);
    if (statSync(from).isDirectory()) {
      copiar(from, to);
      continue;
    }
    try {
      copyFileSync(from, to);
    } catch (err) {
      omitidos.push(to);
      if (err.code !== "EPERM" && err.code !== "EBUSY") throw err;
    }
  }
}

copiar(src, target);

if (omitidos.length) {
  console.warn(`copy-out: ${omitidos.length} archivo(s) bloqueados por el sistema, versión anterior conservada:`);
  for (const f of omitidos) console.warn(`  - ${f}`);
}
console.log(`copy-out: ${sub} listo`);
