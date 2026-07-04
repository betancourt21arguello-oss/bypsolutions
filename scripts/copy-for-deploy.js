import { copyFileSync, mkdirSync } from "fs";
import { dirname } from "path";

const copies = [
  ["dist/form/form.html", "dist/form/index.html"],
  ["dist/track/track.html", "dist/track/index.html"],
  ["invoice/index.html", "dist/invoice/index.html"],
];

for (const [src, dst] of copies) {
  try { mkdirSync(dirname(dst), { recursive: true }); } catch {}
  try { copyFileSync(src, dst); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}
console.log("Deploy assets prepared");
