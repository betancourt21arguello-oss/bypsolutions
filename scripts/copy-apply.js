import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from "fs";
import { dirname } from "path";

// Moves the freshly-built dist/apply.html into dist/aitrainer/apply/index.html
// so the page is served from the clean /aitrainer/apply/ path.
// This is the deploy-critical step: if it's skipped (or run as part of the big
// copy-for-deploy.js that can fail on other apps), the live page keeps serving
// a stale bundle. Run it via `npm run build:apply`.

const applySrc = "dist/apply.html";
const applyDst = "dist/aitrainer/apply/index.html";

try {
  if (!existsSync(applySrc)) {
    console.error(
      `copy-apply: ${applySrc} not found. Run the vite apply build first ` +
        `(vite build --config vite.apply.config.ts).`
    );
    process.exit(1);
  }
  mkdirSync(dirname(applyDst), { recursive: true });
  rmSync(applyDst, { force: true });
  renameSync(applySrc, applyDst);
  console.log(`copy-apply: moved ${applySrc} -> ${applyDst}`);

  // Also deploy the favicon alongside the page so the <link rel="icon"> resolves.
  const faviconSrc = "aitrainer/favicon.ico";
  const faviconDst = "dist/aitrainer/apply/favicon.ico";
  copyFileSync(faviconSrc, faviconDst);
  console.log(`copy-apply: copied ${faviconSrc} -> ${faviconDst}`);
} catch (e) {
  console.error(`copy-apply failed:`, e.message);
  process.exit(1);
}