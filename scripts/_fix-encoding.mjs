import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../aitrainer/podio/src");

function walk(dir, files = []) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, files);
    else if (/\.(tsx|ts|css|json)$/.test(e.name)) files.push(p);
  });
  return files;
}

const files = walk(root);
let fixed = 0;
for (const f of files) {
  const buf = fs.readFileSync(f);
  const currentUtf8 = buf.toString("utf8");
  // Decode raw bytes as Latin-1, then interpret that string as UTF-8 bytes
  // This reverses the double-encoding: UTF-8 -> Latin-1 misinterpretation -> correct UTF-8
  const latin1 = Buffer.from(currentUtf8, "latin1").toString("utf8");
  if (latin1 !== currentUtf8) {
    fs.writeFileSync(f, latin1, "utf8");
    fixed++;
    console.log("FIXED:", path.relative(root, f));
  }
}
console.log(`Done: ${fixed}/${files.length} files needed fixing.`);