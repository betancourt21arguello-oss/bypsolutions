#!/usr/bin/env node
// ============================================================
// Deploy de la aiTrainer App al subdominio app.bypsolutionsbpo.com
// ------------------------------------------------------------
// Uso:  node scripts/deploy-app-subdomain.mjs
// O bien desde otro script:  npm run deploy:app:subdomain
//
// Despliega `dist-app/` (build con vite.app-subdomain.config.ts +
// scripts/prepare-app-subdomain.mjs) en el proyecto Pages
// independiente `byp-aitrainer-app`, que es el que tiene adjunto el
// custom domain app.bypsolutionsbpo.com. Ver docs/app-subdominio.md.
//
// Mismo tratamiento del token y de wrangler que scripts/deploy-apply.mjs:
// el token sale de CLOUDFLARE_API_TOKEN (entorno o .env del repo, que
// esta en .gitignore) y wrangler se invoca con el mismo `node` para que
// funcione igual en Windows, macOS y Linux.
//
// Ojo: la primera vez el proyecto tiene que existir. Si todavia no se
// creo en el dashboard de Cloudflare, wrangler puede pedir crearlo de
// forma interactiva; el paso a paso esta en docs/app-subdominio.md.
// ============================================================

import { spawn } from "child_process";
import { existsSync, readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PROYECTO = "byp-aitrainer-app";
const DIR = "dist-app";

/** Lee el token del entorno y, si no esta, del `.env` de la raiz. */
function resolverToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN.trim();

  const envPath = resolve(RAIZ, ".env");
  if (existsSync(envPath)) {
    const linea = readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith("CLOUDFLARE_API_TOKEN="));
    if (linea) {
      const valor = linea.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
      if (valor) return valor;
    }
  }
  return null;
}

const token = resolverToken();
if (!token) {
  console.error(
    "Falta CLOUDFLARE_API_TOKEN.\n" +
      "  Ponelo en el entorno de esta sesion:\n" +
      '    $env:CLOUDFLARE_API_TOKEN="<token>"\n' +
      "  o agregalo al .env del proyecto (esta en .gitignore).\n" +
      "  El token necesita: Account / Cloudflare Pages / Edit\n" +
      "                  Account / Account Settings / Read"
  );
  process.exit(1);
}

for (const requerido of ["index.html", "functions/api/[[path]].js", "_routes.json"]) {
  if (!existsSync(resolve(RAIZ, DIR, requerido))) {
    console.error(`No existe ${DIR}/${requerido}. Compila primero: npm run build:app:subdomain`);
    process.exit(1);
  }
}

console.log(`Desplegando ${DIR}/ en el proyecto Pages "${PROYECTO}"...\n`);

const hijo = spawn(
  process.execPath,
  [
    resolve(RAIZ, "node_modules", "wrangler", "bin", "wrangler.js"),
    "pages",
    "deploy",
    DIR,
    "--project-name",
    PROYECTO,
  ],
  {
    env: { ...process.env, CLOUDFLARE_API_TOKEN: token },
    shell: false,
    cwd: RAIZ,
    stdio: "inherit",
  }
);

hijo.on("error", (e) => {
  console.error("No se pudo lanzar wrangler:", e.message);
  process.exit(1);
});

hijo.on("close", (code) => process.exit(code ?? 1));
