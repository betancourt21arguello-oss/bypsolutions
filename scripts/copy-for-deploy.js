import { copyFileSync, mkdirSync, renameSync, rmSync } from "fs";
import { dirname } from "path";

const copies = [
  ["track.html", "dist/track.html"],
  ["invoice/index.html", "dist/invoice/index.html"],
  ["aitrainer/index.html", "dist/aitrainer/index.html"],
];

for (const [src, dst] of copies) {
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

const reclutadorSrc = "aitrainer/reclutador/out";
const reclutadorDst = "dist/aitrainer/reclutador";
try {
  mkdirSync(reclutadorDst, { recursive: true });
  rmSync(reclutadorDst, { force: true, recursive: true });
  renameSync(reclutadorSrc, reclutadorDst);
} catch (e) {
  console.warn("copy-for-deploy reclutador:", e.message);
}

const formSrc = "dist/form.html";
const formDst = "dist/form/index.html";
try {
  mkdirSync(dirname(formDst), { recursive: true });
  rmSync(formDst, { force: true });
  renameSync(formSrc, formDst);
} catch (e) {
  console.warn(`copy-for-deploy form:`, e.message);
}

console.log("Deploy assets prepared");
