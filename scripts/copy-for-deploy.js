import fs, { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from "fs";
import { dirname } from "path";
import { writeApplyBuildMeta } from "./apply-build-meta.js";

const copies = [
  ["track/index.html", "dist/track/index.html"],
  ["invoice/index.html", "dist/invoice/index.html"],
  ["aitrainer/index.html", "dist/aitrainer/index.html"],
  ["aitrainer/onboarding/index.html", "dist/aitrainer/onboarding/index.html"],
  ["crm/index.html", "dist/crm/index.html"],
  ["crm/admin/index.html", "dist/crm/admin/index.html"],
  ["rank/index.html", "dist/rank/index.html"],
  ["rank/tasks/index.html", "dist/rank/tasks/index.html"],
  ["rank/clips/index.html", "dist/rank/clips/index.html"],
  ["rooster/index.html", "dist/rooster/index.html"],
];

for (const [src, dst] of copies) {
  try {
    const srcStat = fs.statSync(src);
    const dstExists = fs.existsSync(dst);
    if (dstExists) {
      const dstStat = fs.statSync(dst);
      // Skip copy if destination is newer than source (preserves build output)
      if (dstStat.mtimeMs > srcStat.mtimeMs) {
        console.log(`copy-for-deploy skip ${src}: destination is newer (preserving build output)`);
        continue;
      }
    }
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
  } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

const portalAppPublicAssets = [
  ["portal-app/public/materials/comerciales.mp4", "dist/portal-app/materials/comerciales.mp4"],
  ["portal-app/public/materials/comerciales.png", "dist/portal-app/materials/comerciales.png"],
  ["portal-app/public/materials/poste.png", "dist/portal-app/materials/poste.png"],
];

for (const [src, dst] of portalAppPublicAssets) {
  try { mkdirSync(dirname(dst), { recursive: true }); } catch {}
  try { copyFileSync(src, dst); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

const aitrainerAssets = [
  ["aitrainer/media/GOODPRACTICE.png", "dist/aitrainer/media/GOODPRACTICE.png"],
  ["aitrainer/media/example_4.mp4", "dist/aitrainer/media/example_4.mp4"],
  ["aitrainer/media/example_3.mp4", "dist/aitrainer/media/example_3.mp4"],
  ["aitrainer/media/dishes.mp4", "dist/aitrainer/media/dishes.mp4"],
  ["aitrainer/media/cloth.mp4", "dist/aitrainer/media/cloth.mp4"],
  ["aitrainer/media/poster.png", "dist/aitrainer/media/poster.png"],
  ["aitrainer/media/whatsapp.jpg", "dist/aitrainer/media/whatsapp.jpg"],
  ["aitrainer/media/whatsapp.png", "dist/aitrainer/media/whatsapp.png"],
];

for (const [src, dst] of aitrainerAssets) {
  try { mkdirSync(dirname(dst), { recursive: true }); } catch {}
  try { copyFileSync(src, dst); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

const reclutadorDst = "dist/aitrainer/reclutador";
// `next build` with output:"export" writes to out/; the app's own postbuild step
// then mirrors it into aitrainer/reclutador/dist/aitrainer/reclutador. Accept
// whichever exists so this works with or without that postbuild having run.
const reclutadorCandidates = [
  "aitrainer/reclutador/out",
  "aitrainer/reclutador/dist/aitrainer/reclutador",
];
const reclutadorSrc = reclutadorCandidates.find((p) => existsSync(p));

if (!reclutadorSrc) {
  // The reclutador (Next.js) app is built separately (its own `npm run build`)
  // and its static output is committed under dist/aitrainer/reclutador/.
  // The root CI build does NOT rebuild it (next isn't installed at the root),
  // so skip the copy and preserve the committed output instead of failing.
  console.warn(
    `copy-for-deploy reclutador: no build output found (looked in ${reclutadorCandidates.join(", ")}). ` +
      `Skipping copy and keeping the committed dist/aitrainer/reclutador/ output.`
  );
} else {
  rmSync(reclutadorDst, { force: true, recursive: true });
  mkdirSync(dirname(reclutadorDst), { recursive: true });
  cpSync(reclutadorSrc, reclutadorDst, { recursive: true });
  console.log(`copy-for-deploy reclutador: copied from ${reclutadorSrc}`);
}

const vendedorDst = "dist/aitrainer/vendedor";
const vendedorCandidates = [
  "aitrainer/vendedor/out",
  "aitrainer/vendedor/dist/aitrainer/vendedor",
];
const vendedorSrc = vendedorCandidates.find((p) => existsSync(p));

if (!vendedorSrc) {
  console.warn(
    `copy-for-deploy vendedor: no build output found (looked in ${vendedorCandidates.join(", ")}). ` +
      `Skipping copy and keeping the committed dist/aitrainer/vendedor/ output.`
  );
} else {
  rmSync(vendedorDst, { force: true, recursive: true });
  mkdirSync(dirname(vendedorDst), { recursive: true });
  cpSync(vendedorSrc, vendedorDst, { recursive: true });
  console.log(`copy-for-deploy vendedor: copied from ${vendedorSrc}`);
}

const ganaConIaDst = "dist/aitrainer/gana-con-ia";
const ganaConIaCandidates = [
  "aitrainer/gana-con-ia/out",
  "aitrainer/gana-con-ia/dist/aitrainer/gana-con-ia",
];
const ganaConIaSrc = ganaConIaCandidates.find((p) => existsSync(p));

if (!ganaConIaSrc) {
  console.warn(
    `copy-for-deploy gana-con-ia: no build output found (looked in ${ganaConIaCandidates.join(", ")}). ` +
      `Skipping copy and keeping the committed dist/aitrainer/gana-con-ia/ output.`
  );
} else {
  rmSync(ganaConIaDst, { force: true, recursive: true });
  mkdirSync(dirname(ganaConIaDst), { recursive: true });
  cpSync(ganaConIaSrc, ganaConIaDst, { recursive: true });
  console.log(`copy-for-deploy gana-con-ia: copied from ${ganaConIaSrc}`);
}

const quizDst = "dist/aitrainer/quiz";
const quizCandidates = [
  "aitrainer/quiz/out",
  "aitrainer/quiz/dist/aitrainer/quiz",
];
const quizSrc = quizCandidates.find((p) => existsSync(p));

if (!quizSrc) {
  console.warn(
    `copy-for-deploy quiz: no build output found (looked in ${quizCandidates.join(", ")}). ` +
      `Skipping copy and keeping the committed dist/aitrainer/quiz/ output.`
  );
} else {
  rmSync(quizDst, { force: true, recursive: true });
  mkdirSync(dirname(quizDst), { recursive: true });
  cpSync(quizSrc, quizDst, { recursive: true });
  console.log(`copy-for-deploy quiz: copied from ${quizSrc}`);
}

const patrocinaDst = "dist/aitrainer/patrocina";
const patrocinaSrc = "aitrainer/patrocina/dist";
if (!existsSync(patrocinaSrc)) {
  console.warn(
    `copy-for-deploy patrocina: no build output found at ${patrocinaSrc}. ` +
      `Skipping copy (build:patrocina must run first).`
  );
} else {
  rmSync(patrocinaDst, { force: true, recursive: true });
  mkdirSync(dirname(patrocinaDst), { recursive: true });
  cpSync(patrocinaSrc, patrocinaDst, { recursive: true });
  console.log(`copy-for-deploy patrocina: copied from ${patrocinaSrc}`);
}

const formSrc = "dist/form.html";
const formDst = "dist/form/index.html";
try {
  if (existsSync(formSrc)) {
    mkdirSync(dirname(formDst), { recursive: true });
    rmSync(formDst, { force: true });
    renameSync(formSrc, formDst);
  } else {
    // Already renamed by a previous run: keep the deployed output instead of
    // deleting it (re-running this script must never destroy dist/).
    console.warn(`copy-for-deploy form: ${formSrc} missing, keeping existing output`);
  }
} catch (e) {
  console.warn(`copy-for-deploy form:`, e.message);
}

const applySrc = "dist/apply.html";
const applyDst = "dist/aitrainer/apply/index.html";
try {
  if (existsSync(applySrc)) {
    // No se hace rename: hay que inyectar el build ID y escribir version.json
    // para que el auto-update del apply funcione tambien en el build completo.
    writeApplyBuildMeta(readFileSync(applySrc, "utf8"), applyDst);
    rmSync(applySrc, { force: true });
    // Deploy the favicon alongside the apply page so the <link rel="icon"> resolves.
    copyFileSync("aitrainer/favicon.ico", "dist/aitrainer/apply/favicon.ico");

    // Portal de metodo de pago: mismo bundle en una subruta propia.
    //
    // Hace falta el archivo fisico porque la regla
    // `/aitrainer/apply/* -> /aitrainer/apply/index.html` de `_redirects` no se
    // esta aplicando en produccion: las subrutas caen en `/* -> /index.html` y
    // sirven la landing. Un archivo en disco lo sirve Cloudflare siempre.
    // Ver la nota larga en scripts/copy-apply.js.
    const paymentDir = "dist/aitrainer/apply/addpaymentmethod";
    if (existsSync(applyDst)) {
      mkdirSync(paymentDir, { recursive: true });
      copyFileSync(applyDst, `${paymentDir}/index.html`);
      console.log("copy-for-deploy apply: portal addpaymentmethod generado");
    }
  } else {
    console.warn(`copy-for-deploy apply: ${applySrc} missing, keeping existing output`);
  }
} catch (e) {
  console.warn(`copy-for-deploy apply:`, e.message);
}

try {
  mkdirSync("dist/aitrainer/entrena-la-ia-hoy", { recursive: true });
  copyFileSync("favicon.ico", "dist/aitrainer/entrena-la-ia-hoy/favicon.ico");
} catch (e) {
  console.warn(`copy-for-deploy entrena-la-ia-hoy favicon:`, e.message);
}

try {
  mkdirSync("dist/aitrainer/eod", { recursive: true });
  copyFileSync("favicon.ico", "dist/aitrainer/eod/favicon.ico");
} catch (e) {
  console.warn(`copy-for-deploy eod favicon:`, e.message);
}

// The /firebaseai portal must exist only at the site root (dist/firebaseai).
// Every Vite entry that keeps the default publicDir copies public/* verbatim
// into its own outDir, which would publish the portal (and its data snapshot)
// under several unrelated routes. Remove those stray copies after the build.
const removeStrayFirebaseai = (dir, depth) => {
  if (depth > 6 || !existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = dir + "/" + entry;
    let isDir = false;
    try { isDir = statSync(full).isDirectory(); } catch { continue; }
    if (!isDir) continue;
    if (entry === "firebaseai") {
      if (full.replace(/\\/g, "/") !== "dist/firebaseai") {
        rmSync(full, { force: true, recursive: true });
        console.log("copy-for-deploy removed stray copy: " + full);
      }
    } else {
      removeStrayFirebaseai(full, depth + 1);
    }
  }
};
removeStrayFirebaseai("dist", 0);

// /firebaseai es un portal INTERNO: no se publica en ninguna ruta. Sus datos
// viven en scripts/firebaseai/private-data (fuera de public/, ignorado por git).
rmSync("dist/firebaseai", { force: true, recursive: true });

// Copy Cloudflare Pages config and static public assets to dist/
// (dist/ is the publish directory for wrangler pages deploy dist)
const publicToDist = [
  ["public/_routes.json", "dist/_routes.json"],
  ["public/_redirects", "dist/_redirects"],
  ["public/_headers", "dist/_headers"],
];
for (const [src, dst] of publicToDist) {
  try { copyFileSync(src, dst); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

// Copy QA portal static assets
const qaAssets = [
  ["public/qa", "dist/qa"],
  ["public/qa-form", "dist/qa-form"],
  ["public/aitrainer", "dist/aitrainer"],
];
for (const [src, dst] of qaAssets) {
  try { cpSync(src, dst, { recursive: true }); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

// Copy Pages Functions to dist/functions/
const functionsToDist = [
  ["functions/qa", "dist/functions/qa"],
  ["functions/qa-form", "dist/functions/qa-form"],
  ["functions/aitrainer", "dist/functions/aitrainer"],
];
for (const [src, dst] of functionsToDist) {
  try { cpSync(src, dst, { recursive: true }); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

console.log("Deploy assets prepared");
