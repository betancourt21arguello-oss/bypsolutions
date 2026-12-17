// Genera el formulario estático de /aitrainer/onboarding/ dentro de dist/ para
// que Cloudflare Pages lo publique en https://bypsolutionsbpo.com/aitrainer/onboarding
//
// El backend (Playwright + Chromium) NO corre en Cloudflare Pages Functions:
// vive en un servidor Node aparte y la Function
// functions/aitrainer/onboarding/[[path]].js hace de proxy /api, /admin y /healthz
// usando la variable de entorno ONBOARDING_BACKEND_URL del proyecto Pages.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "aitrainer", "onboarding");
const out = path.join(root, "dist", "aitrainer", "onboarding");
const BASE = "/aitrainer/onboarding";

fs.mkdirSync(path.join(out, "assets"), { recursive: true });

const html = fs
  .readFileSync(path.join(src, "views", "onboarding.html"), "utf8")
  .replaceAll("%%BASE%%", BASE);
fs.writeFileSync(path.join(out, "index.html"), html, "utf8");

for (const file of ["onboarding.css", "onboarding.js", "admin.css"]) {
  fs.copyFileSync(path.join(src, "public", file), path.join(out, "assets", file));
}

console.log(`onboarding pages build -> dist/aitrainer/onboarding (${BASE})`);
