import { copyFileSync, mkdirSync, renameSync, rmSync } from "fs";
import { dirname } from "path";

const copies = [
  ["dist/track/track.html", "dist/track/index.html"],
  ["invoice/index.html", "dist/invoice/index.html"],
];

for (const [src, dst] of copies) {
  try { mkdirSync(dirname(dst), { recursive: true }); } catch {}
  try { copyFileSync(src, dst); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
}

// Move the built candidate form into a clean directory index (dist/form/index.html)
// and remove the .html at the root. Serving it from /form/ (not /form.html) prevents
// Netlify's Pretty-URLs redirect (/form.html -> /form) from looping with the rewrites.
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
