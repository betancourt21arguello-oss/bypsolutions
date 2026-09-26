/**
 * Envoltura de `next build` con reintentos.
 *
 * POR QUE EXISTE (investigado 2026-09-26):
 *   `next build` estaba fallando de forma intermitente en Windows con
 *     Error: UNKNOWN: unknown error, open '...\.next\server\pages-manifest.json'
 *     errno: -4094
 *   y en otras corridas sobre
 *     '...\.next\diagnostics\build-diagnostics.json'
 *
 *   No es un error de codigo: el build COMPILA bien y genera las paginas, y
 *   revienta en los ultimos pasos cuando Next escribe sus archivos de
 *   manifiesto. Cambia de archivo en cada corrida, lo que apunta a que lo
 *   bloquea es el antivirus/indizador de Windows sobre `.next`, no una
 *   dependencia concreta. Limpiar `.next` ayuda pero no lo elimina.
 *
 *   La salida estatica (`out/`) llega a estar completa, pero el proceso marca
 *   fallo y por eso la cadena `npm run build` de la raiz se cortaba a mitad,
 *   dejando sin reconstruir el podio y los bundles siguientes.
 *
 * QUE HACE:
 *   1) Limpia `.next` en cada intento.
 *   2) Reintenta hasta 3 veces con espera creciente.
 *   3) Falla de verdad solo si se agotan los intentos, para no enmascarar un
 *      error real de compilacion.
 *
 * Uso: node scripts/build.js
 */
import { spawn } from "child_process";
import { rmSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const MAX_INTENTOS = 3;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

function correrNext() {
  return new Promise((resolve) => {
    const p = spawn("npm", ["run", "build:next"], {
      cwd: raiz,
      stdio: "inherit",
      shell: true,
    });
    p.on("close", (code) => resolve(code ?? 1));
    p.on("error", () => resolve(1));
  });
}

for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
  if (intento > 1) {
    console.log(`\n[build] reintento ${intento} de ${MAX_INTENTOS}...`);
    await dormir(3000 * intento);
  }
  // Limpiar .next en cada intento: si un archivo quedo bloqueado por el
  // antivirus, arrastrarlo al siguiente intento reproduce el fallo.
  const next = join(raiz, ".next");
  if (existsSync(next)) {
    try {
      rmSync(next, { recursive: true, force: true });
    } catch (e) {
      console.warn(`[build] no se pudo limpiar .next: ${e.message}`);
    }
  }

  const codigo = await correrNext();
  if (codigo === 0) {
    console.log(`[build] OK en el intento ${intento}.`);
    process.exit(0);
  }
  console.log(`[build] intento ${intento} fallo con codigo ${codigo}.`);
}

// postbuild: espeja out/ en dist/. Se corre ACA y no como hook de npm porque
// npm solo dispara postbuild si build termina con codigo 0, y justamente el
// fallo que corrige este script es un codigo distinto de 0 con la salida ya
// generada. Despues de un reintento exitoso, un exito real es la unica forma de
// llegar aqui.
const post = spawn("npm", ["run", "postbuild"], {
  cwd: raiz,
  stdio: "inherit",
  shell: true,
});
post.on("close", (c) => process.exit(c ?? 1));

console.error(`[build] FALLO tras ${MAX_INTENTOS} intentos.`);
process.exit(1);
