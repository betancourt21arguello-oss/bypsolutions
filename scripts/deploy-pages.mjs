// Despliegue de producción de byp-solutions.
//
// Un `wrangler pages deploy dist` ejecutado desde otra carpeta (por ejemplo
// aitrainer/podio) publica un dist parcial como raíz del sitio: se pierden la
// landing, las Functions y todas las APIs (/aitrainer/eod/api/* empieza a
// devolver 405). Este guard exige que el dist sea el del repo completo y que
// el bundle de Functions esté presente antes de tocar producción.
import { existsSync, readFileSync } from "fs";
import { execSync } from "child_process";

const REQUIRED = [
  "dist/index.html",
  "dist/aitrainer/eod/index.html",
  "dist/aitrainer/onboarding/index.html",
  "dist/aitrainer/podio/index.html",
  "dist/functions/aitrainer/eod/api/[[path]].js",
  "dist/functions/aitrainer/login/api/[[path]].js",
  "dist/functions/aitrainer/onboarding/[[path]].js",
  "dist/_routes.json",
];

for (const file of REQUIRED) {
  if (!existsSync(file)) {
    console.error(`deploy:pages abortado: falta ${file}.`);
    console.error("Corre `npm run build` completo desde la raíz (o `npm run build:podio` solo si únicamente falta el bundle de Podio).");
    process.exit(1);
  }
}

const landing = readFileSync("dist/index.html", "utf8");
if (!landing.includes("ByP Solutions | Premium AI-Powered BPO")) {
  console.error("deploy:pages abortado: dist/index.html no es la landing de ByP.");
  console.error("Parece el build de otra app (p. ej. el de Podio). Nunca despliegues aitrainer/podio/dist como raíz.");
  process.exit(1);
}

execSync(
  "npx wrangler pages deploy dist --project-name byp-solutions --branch main --commit-dirty=true",
  { stdio: "inherit" },
);
