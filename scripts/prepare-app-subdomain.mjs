#!/usr/bin/env node
// ============================================================
// Prepara `dist-app/` para el proyecto Pages del subdominio
// ------------------------------------------------------------
// Uso:  node scripts/prepare-app-subdomain.mjs
// (el script `build:app:subdomain` de package.json ya lo encadena
//  después del build de Vite; ver docs/app-subdominio.md)
//
// POR QUE EXISTE
//
// La app en el subdominio app.bypsolutionsbpo.com se despliega como
// proyecto Pages independiente (`byp-aitrainer-app`) con la raiz en `/`:
// su API vive en `/api/*`, no en `/aitrainer/app/api/*`. Para no tener
// dos copias de la Function que mantener a mano, este script deriva el
// paquete desde las fuentes canonicas del repo:
//
//   functions/aitrainer/app/api/[[path]].js  -> dist-app/functions/api/[[path]].js
//   functions/aitrainer/_shared/...          -> dist-app/functions/_shared/...
//   aitrainer/podio/src/utils/podioPayout.js (+ su cierre de imports)
//
// y solo reescribe las dos rutas de import relativas, que cambian
// porque el archivo queda un nivel mas cerca de la raiz de functions/.
// Si manana cambia un import en la fuente canonica y el parche de
// abajo ya no encuentra el texto, el script aborta en vez de publicar
// un paquete roto.
// ============================================================

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST_APP = resolve(RAIZ, "dist-app");

if (!existsSync(resolve(DIST_APP, "index.html"))) {
  console.error("prepare-app-subdomain: falta dist-app/index.html.");
  console.error("Compila primero: npm run build:app:subdomain  (o `vite build --config vite.app-subdomain.config.ts`)");
  process.exit(1);
}

function destino(dstRel) {
  return resolve(DIST_APP, dstRel);
}

function copiar(srcRel, dstRel) {
  const dst = destino(dstRel);
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(resolve(RAIZ, srcRel), dst);
  console.log(`prepare-app-subdomain: ${srcRel} -> ${dstRel}`);
}

function copiarConParche(srcRel, dstRel, parches) {
  let contenido = readFileSync(resolve(RAIZ, srcRel), "utf8");
  for (const [antes, despues] of parches) {
    if (!contenido.includes(antes)) {
      console.error(`prepare-app-subdomain: no encontre el import esperado en ${srcRel}:`);
      console.error(`  ${antes}`);
      console.error("La Function canonica cambio: actualiza los parches de este script (y de paso revisa docs/app-subdominio.md).");
      process.exit(1);
    }
    contenido = contenido.split(antes).join(despues);
  }
  const dst = destino(dstRel);
  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, contenido);
  console.log(`prepare-app-subdomain: ${srcRel} -> ${dstRel} (imports adaptados)`);
}

// --- Functions -------------------------------------------------------------
// Se limpia el arbol anterior para que un archivo borrado en origen no
// sobreviva como fantasma en el paquete.
rmSync(destino("functions"), { force: true, recursive: true });

copiarConParche("functions/aitrainer/app/api/[[path]].js", "functions/api/[[path]].js", [
  ["../../../../aitrainer/podio/src/utils/podioPayout.js", "../_shared/podio/podioPayout.js"],
  ["../../_shared/linkedAccounts.js", "../_shared/linkedAccounts.js"],
]);

copiar("functions/aitrainer/_shared/linkedAccounts.js", "functions/_shared/linkedAccounts.js");

// Cierre de imports de podioPayout.js: pagoCompartido, rosterAliases y
// referidoMatch solo se importan entre si (./x.js, mismo directorio), asi
// que copiar los cuatro archivos tal cual alcanza.
for (const archivo of ["podioPayout.js", "pagoCompartido.js", "rosterAliases.js", "referidoMatch.js"]) {
  copiar(`aitrainer/podio/src/utils/${archivo}`, `functions/_shared/podio/${archivo}`);
}

// --- _routes.json: solo la API corre como Function -------------------------
writeFileSync(
  destino("_routes.json"),
  JSON.stringify({ version: 1, include: ["/api/*"] }, null, 2) + "\n",
);
console.log("prepare-app-subdomain: _routes.json (include /api/*)");

// --- _redirects: SPA en la raiz ---------------------------------------------
// Mismo patron que el resto del sitio: primero los archivos reales y la
// API, y al final el catch-all a la carpeta raiz. Ojo: una regla 200 con
// destino terminado en .html se descarta como bucle infinito, por eso el
// destino es "/" y no "/index.html".
writeFileSync(
  destino("_redirects"),
  [
    "# aiTrainer App en subdominio propio (app.bypsolutionsbpo.com)",
    "# Generado por scripts/prepare-app-subdomain.mjs — no editar a mano.",
    "",
    "# API (Pages Function) antes del catch-all SPA.",
    "/api/* /api/:splat 200",
    "",
    "# Archivos reales de la PWA (sin esto el catch-all los reescribe al index).",
    "/manifest.webmanifest /manifest.webmanifest 200",
    "/sw.js /sw.js 200",
    "/favicon.ico /favicon.ico 200",
    "/logo.png /logo.png 200",
    "/assets/* /assets/:splat 200",
    "/icons/* /icons/:splat 200",
    "",
    "# SPA: cualquier otra ruta sirve el index de la app.",
    "/* / 200",
    "",
  ].join("\n"),
);
console.log("prepare-app-subdomain: _redirects");

// --- _headers: nada de cache para SW ni manifest ------------------------------
writeFileSync(
  destino("_headers"),
  [
    "# aiTrainer App (subdominio) — generado por scripts/prepare-app-subdomain.mjs",
    "",
    "/sw.js",
    "  Cache-Control: no-store, no-cache, must-revalidate, max-age=0",
    "  Content-Type: application/javascript; charset=utf-8",
    "",
    "/manifest.webmanifest",
    "  Cache-Control: no-store, no-cache, must-revalidate, max-age=0",
    "  Content-Type: application/manifest+json; charset=utf-8",
    "",
  ].join("\n"),
);
console.log("prepare-app-subdomain: _headers");

console.log("\ndist-app/ listo para desplegar: npm run deploy:app:subdomain");
