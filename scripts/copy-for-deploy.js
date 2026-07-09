import { copyFileSync, mkdirSync, renameSync, rmSync } from "fs";
import { dirname } from "path";

const copies = [
  ["track.html", "dist/track/index.html"],
  ["crm/index.html", "dist/crm/index.html"],
  ["crm/admin/index.html", "dist/crm/admin/index.html"],
  ["invoice/index.html", "dist/invoice/index.html"],
];

for (const [src, dst] of copies) {
  try { mkdirSync(dirname(dst), { recursive: true }); } catch {}
  try { copyFileSync(src, dst); } catch (e) { console.warn(`copy-for-deploy ${src}:`, e.message); }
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
