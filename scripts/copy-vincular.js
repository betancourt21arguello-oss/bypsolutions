import { copyFileSync, existsSync, mkdirSync, rmSync } from "fs";

// Moves dist/vincular.html to dist/aitrainer/vincular/index.html and copies
// the same file to dist/aitrainer/colaboradores/vincular/index.html (the
// portal is published under both clean paths). Same deploy-critical pattern
// as copy-create-account.js: if this step is skipped, the routes keep
// serving nothing (or an old bundle).

const src = "dist/vincular.html";
const outDirs = [
  "dist/aitrainer/vincular",
  "dist/aitrainer/colaboradores/vincular",
];

try {
  if (!existsSync(src)) {
    console.error(
      `copy-vincular: ${src} not found. Run the vite vincular build first ` +
        "(vite build --config vite.vincular.config.ts)."
    );
    process.exit(1);
  }

  for (const outDir of outDirs) {
    mkdirSync(outDir, { recursive: true });
    copyFileSync(src, `${outDir}/index.html`);
    copyFileSync("aitrainer/favicon.ico", `${outDir}/favicon.ico`);
    console.log(`copy-vincular: copied ${src} -> ${outDir}/index.html`);
  }
  rmSync(src, { force: true });
} catch (e) {
  console.error(`copy-vincular failed:`, e.message);
  process.exit(1);
}
