import fs from "fs";
import path from "path";

const distDir = path.resolve("dist/aitrainer/gana-con-ia");

function fixEncoding(filePath: string) {
  let content = fs.readFileSync(filePath, "utf-8");
  
  const fixes: Record<string, string> = {
    "dÃƒÂ­a": "día",
    "iÃƒÂ³n": "ión",
    "aÃƒÂ±o": "año",
    "ÃƒÂ±a": "ña",
    "ÃƒÂ©": "é",
    "Ãƒ­": "í",
    "Ãƒ³": "ó",
    "Ãƒº": "ú",
    "Ãƒ": "í",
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

function walk(dir: string) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (entry.isFile() && (entry.name.endsWith(".html") || entry.name.endsWith(".js") || entry.name.endsWith(".css"))) {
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
