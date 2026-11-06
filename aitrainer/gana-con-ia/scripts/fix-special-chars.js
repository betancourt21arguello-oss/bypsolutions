const fs = require("fs");
const file = "src/components/quiz/QuizApp.tsx";
let content = fs.readFileSync(file, "utf8");
const fixes = {
  "Ã—": "×",
  "Â·": "·",
  "Ã³": "ó",
  "Ã¡": "á",
  "Ã©": "é",
  "Ã­": "í",
  "Ãº": "ú",
  "Ã±": "ñ",
  "Â¿": "¿",
  "Â¡": "¡",
  "â‰ˆ": "≈",
};
let count = 0;
for (const [bad, good] of Object.entries(fixes)) {
  const regex = new RegExp(bad.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
  const matches = content.match(regex) || [];
  if (matches.length) {
    content = content.split(bad).join(good);
    count += matches.length;
    console.log(bad + " -> " + good + ": " + matches.length + " replacements");
  }
}
fs.writeFileSync(file, content, "utf8");
console.log("Total replacements: " + count);
