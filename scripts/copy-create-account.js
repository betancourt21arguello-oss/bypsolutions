import { copyFileSync, existsSync, mkdirSync, rmSync } from "fs";

// Moves dist/create-account.html to dist/aitrainer/create-account/index.html
// and copies the favicon next to it. Same deploy-critical pattern as
// copy-registro.js / copy-nueva-cuenta.js: if this step is skipped,
// /aitrainer/create-account/ keeps serving nothing (or an old bundle).

const src = "dist/create-account.html";
const outDir = "dist/aitrainer/create-account";
const dst = `${outDir}/index.html`;

try {
  if (!existsSync(src)) {
    console.error(
      `copy-create-account: ${src} not found. Run the vite create-account build first ` +
        "(vite build --config vite.create-account.config.ts)."
    );
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  copyFileSync(src, dst);
  rmSync(src, { force: true });
  console.log(`copy-create-account: moved ${src} -> ${dst}`);

  copyFileSync("aitrainer/favicon.ico", `${outDir}/favicon.ico`);
  console.log(`copy-create-account: copied favicon -> ${outDir}/favicon.ico`);
} catch (e) {
  console.error(`copy-create-account failed:`, e.message);
  process.exit(1);
}
