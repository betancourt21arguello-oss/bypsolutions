import { createHash } from "crypto";
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { dirname } from "path";

// ---------------------------------------------------------------------------
// Escribe el index.html final del apply con el build ID inyectado y genera
// dist/aitrainer/apply/version.json, que es lo que consulta autoUpdate.ts en
// cada acceso para forzar la recarga de telefonos con versiones viejas.
//
// Lo usan los DOS caminos de build:
//   * scripts/copy-apply.js      -> npm run build:apply
//   * scripts/copy-for-deploy.js -> npm run build (build completo)
// Antes solo lo hacia copy-apply, asi que un build completo publicaba un
// index.html sin el meta y el auto-update nunca se activaba.
// ---------------------------------------------------------------------------

const VERSION_TS = "aitrainer/apply/version.ts";
const VERSION_JSON = "dist/aitrainer/apply/version.json";

function readAppVersion() {
  try {
    const match = /APP_VERSION\s*=\s*["']([^"']+)["']/.exec(
      readFileSync(VERSION_TS, "utf8")
    );
    return match ? match[1] : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * @param {string} rawHtml contenido de dist/apply.html (sin procesar)
 * @param {string} dst ruta final del index.html
 * @returns {{ buildId: string, version: string }}
 */
export function writeApplyBuildMeta(rawHtml, dst = "dist/aitrainer/apply/index.html") {
  // El hash se calcula ANTES de inyectar los metas: solo importa que cambie
  // cuando cambie el bundle, no que sea el hash del archivo final.
  const buildId = createHash("sha256").update(rawHtml).digest("hex").slice(0, 16);
  const version = readAppVersion();

  const injectedHtml = rawHtml.includes('name="app-build-id"')
    ? rawHtml
    : rawHtml.replace(
        /<head([^>]*)>/i,
        `<head$1>\n` +
          `    <meta name="app-build-id" content="${buildId}" />\n` +
          `    <meta name="app-version-url" content="/aitrainer/apply/version.json" />`
      );

  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, injectedHtml, "utf8");

  writeFileSync(
    VERSION_JSON,
    JSON.stringify(
      {
        buildId,
        version,
        builtAt: new Date().toISOString(),
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  console.log(`apply build: ${dst} (build ${buildId})`);
  console.log(`apply build: ${VERSION_JSON} (${version})`);

  return { buildId, version };
}
