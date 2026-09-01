const fs = require("fs");
const path = require("path");

const distDir = path.resolve(__dirname, "..", "..", "..", "dist", "aitrainer", "gana-con-ia");

function fixEncoding(filePath) {
  let content = fs.readFileSync(filePath, "utf-8");

  const fixes = {
    "Â¿": "¿",
    "Â¡": "¡",
    "Ã¡": "á",
    "Ã©": "é",
    "Ã­": "í",
    "Ã³": "ó",
    "Ãº": "ú",
    "Ã±": "ñ",
    "ÃƒÂ¡": "á",
    "ÃƒÂ©": "é",
    "ÃƒÂ­": "í",
    "ÃƒÂ³": "ó",
    "ÃƒÂº": "ú",
    "ÃƒÂ±": "ñ",
    "dÃƒÂ¡a": "día",
    "iÃƒÂ³n": "ión",
    "aÃƒÂ±o": "año",
    "inversiÃƒÂ³n": "inversión",
    "EvaluaciÃƒÂ³n": "Evaluación",
    "producciÃƒÂ³n": "producción",
    "operaciÃƒÂ³n": "operación",
    "particiÃƒÂ³n": "partición",
    "dÃ¡a": "día",
    "iÃ³n": "ión",
    "aÃ±o": "año",
    "inversió": "inversión",
    "Evaluació": "Evaluación",
    "producció": "producción",
    "operació": "operación",
    "partició": "partición",
    "â‰ˆ": "≈",
    "Ã": "í",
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
