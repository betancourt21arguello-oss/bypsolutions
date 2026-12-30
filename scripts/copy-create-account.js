import { copyFileSync, existsSync, mkdirSync, rmSync } from "fs";

// Moves the two create-account bundles to their clean paths and copies the
// favicon next to each one:
//   dist/create-account.html     -> dist/aitrainer/create-account/index.html
//   dist/create-account-new.html -> dist/aitrainer/create-account/new/index.html
// Same deploy-critical pattern as copy-registro.js / copy-nueva-cuenta.js: if
// this step is skipped, the routes keep serving nothing (or an old bundle).

const pages = [
  ["dist/create-account.html", "dist/aitrainer/create-account", "vite.create-account.config.ts"],
  ["dist/create-account-new.html", "dist/aitrainer/create-account/new", "vite.create-account-new.config.ts"],
];

try {
  for (const [src, outDir, config] of pages) {
    const dst = `${outDir}/index.html`;
    if (!existsSync(src)) {
      console.error(
        `copy-create-account: ${src} not found. Run its vite build first (vite build --config ${config}).`
      );
      process.exit(1);
    }

    mkdirSync(outDir, { recursive: true });
    copyFileSync(src, dst);
    rmSync(src, { force: true });
    console.log(`copy-create-account: moved ${src} -> ${dst}`);

    copyFileSync("aitrainer/favicon.ico", `${outDir}/favicon.ico`);
    console.log(`copy-create-account: copied favicon -> ${outDir}/favicon.ico`);
  }
} catch (e) {
  console.error(`copy-create-account failed:`, e.message);
  process.exit(1);
}
