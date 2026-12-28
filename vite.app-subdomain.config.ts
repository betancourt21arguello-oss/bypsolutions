import path from "path";
import { fileURLToPath } from "url";
import { createAppConfig } from "./vite.app.config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Build de la aiTrainer App para su subdominio propio:
 * https://app.bypsolutionsbpo.com/ (raíz, sin subruta).
 *
 * Sale a `dist-app/` (fuera del `dist/` del sitio principal) porque se
 * despliega como proyecto de Pages independiente (`byp-aitrainer-app`).
 * Después del build hay que correr scripts/prepare-app-subdomain.mjs, que el
 * script `build:app:subdomain` de package.json ya encadena.
 * Ver docs/app-subdominio.md.
 */
export default createAppConfig({
  basePath: "/",
  outDir: path.resolve(__dirname, "dist-app"),
});
