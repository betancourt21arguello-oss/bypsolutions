const fs = require("fs");
const path = require("path");

const distDir = path.resolve(__dirname, "..", "..", "..", "dist", "aitrainer", "gana-con-ia");

function fixEncoding(filePath) {
  let content = fs.readFileSync(filePath, "utf-8");

  const fixes = {
    "dÃ­a": "día",
    "inversiÃ³n": "inversión",
    "EvaluaciÃ³n": "Evaluación",
    "producciÃ³n": "producción",
    "operaciÃ³n": "operación",
    "particiÃ³n": "partición",
    "reglas claras": "reglas claras",
  };

  let changed = false;
  for (const [bad, good] of Object.entries(fixes)) {
    if (content.includes(bad)) {
      content = content.split(bad).join(good);
      changed = true;
    }
  }

  if (changed) {
    fs.writeFileSync(filePath, content, "utf-8");
    console.log(`fixed encoding: ${path.relative(distDir, filePath)}`);
  }
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (
      entry.isFile() &&
      (entry.name.endsWith(".html") || entry.name.endsWith(".js") || entry.name.endsWith(".css"))
    ) {
      fixEncoding(full);
    }
  }
}

if (fs.existsSync(distDir)) {
  walk(distDir);
  console.log("Encoding fix complete");
} else {
  console.warn("dist/aitrainer/gana-con-ia not found");
}
