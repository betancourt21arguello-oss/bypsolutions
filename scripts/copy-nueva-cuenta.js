import { copyFileSync, existsSync, mkdirSync, rmSync } from "fs";

// Moves dist/nueva-cuenta.html to dist/aitrainer/nueva-cuenta/index.html and
// copies the favicon next to it. Same deploy-critical pattern as copy-registro.js:
// if this step is skipped, /aitrainer/nueva-cuenta/ keeps serving an old bundle.

const src = "dist/nueva-cuenta.html";
const outDir = "dist/aitrainer/nueva-cuenta";
const dst = `${outDir}/index.html`;

try {
  if (!existsSync(src)) {
    console.error(
      `copy-nueva-cuenta: ${src} not found. Run the vite nueva-cuenta build first ` +
        "(vite build --config vite.nueva-cuenta.config.ts)."
    );
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  copyFileSync(src, dst);
  rmSync(src, { force: true });
  console.log(`copy-nueva-cuenta: moved ${src} -> ${dst}`);

  copyFileSync("aitrainer/favicon.ico", `${outDir}/favicon.ico`);
  console.log(`copy-nueva-cuenta: copied favicon -> ${outDir}/favicon.ico`);
} catch (e) {
  console.error(`copy-nueva-cuenta failed:`, e.message);
  process.exit(1);
}
