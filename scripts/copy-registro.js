import { copyFileSync, existsSync, mkdirSync, rmSync } from "fs";

// Moves dist/registro.html to dist/aitrainer/registro/index.html and copies
// the favicon next to it. Same deploy-critical pattern as copy-apply.js: if
// this step is skipped, /aitrainer/registro/ keeps serving an old bundle.

const src = "dist/registro.html";
const outDir = "dist/aitrainer/registro";
const dst = `${outDir}/index.html`;

try {
  if (!existsSync(src)) {
    console.error(
      `copy-registro: ${src} not found. Run the vite registro build first ` +
        "(vite build --config vite.registro.config.ts)."
    );
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  copyFileSync(src, dst);
  rmSync(src, { force: true });
  console.log(`copy-registro: moved ${src} -> ${dst}`);

  copyFileSync("aitrainer/favicon.ico", `${outDir}/favicon.ico`);
  console.log(`copy-registro: copied favicon -> ${outDir}/favicon.ico`);
} catch (e) {
  console.error(`copy-registro failed:`, e.message);
  process.exit(1);
}
