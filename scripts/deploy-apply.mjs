#!/usr/bin/env node
// ============================================================
// Deploy del formulario de postulación a Cloudflare Pages
// ------------------------------------------------------------
// Uso:  node scripts/deploy-apply.mjs
// O bien desde otro script:  npm run deploy:apply
//
// POR QUE EXISTE
//
// El deploy es `wrangler pages deploy dist`, y hay dos fricciones que hacen
// que fallar a mano desde PowerShell:
//
//   1. El token. La sesion OAuth de wrangler se uso hasta el 2026-09-27 y ya no
//      se renueva sola en modo no interactivo. El token se lee de CLOUDFLARE_API_TOKEN
//      en el entorno, o de CLOUDFLARE_API_TOKEN en el `.env` (que esta en
//      .gitignore, asi que el token nunca se commitea).
//
//   2. `npx wrangler` desde Node. Lanzar `npx.cmd` con shell:false revienta en
//      child_process en Windows sin ejecutar nada, y el error sale truncado.
//      Por eso se invoca el binario de wrangler con el mismo `node`.
//
// QUE SE SUBE
//
// Cloudflare Pages no permite desplegar una subcarpeta suelta, asi que se sube
// `dist` entero. En la practica no es un deploy grande: wrangler deduplica
// contra el despliegue anterior y solo viaja lo que cambio (la ultima vez, 45
// de 578 archivos en 3.5 s). Por eso hay que compilar antes:
//     npm run build:apply
// ============================================================

import { spawn } from "child_process";
import { readFileSync, existsSync, openSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PROYECTO = "byp-solutions";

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

if (!existsSync(resolve(RAIZ, "dist", "aitrainer", "apply", "index.html"))) {
  console.error("No existe dist/aitrainer/apply/index.html. Compila primero: npm run build:apply");
  process.exit(1);
}

console.log(`Desplegando dist/ en el proyecto Pages "${PROYECTO}"...\n`);

const hijo = spawn(
  process.execPath,
  ["node_modules\\wrangler\\bin\\wrangler.js", "pages", "deploy", "dist", "--project-name", PROYECTO],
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
