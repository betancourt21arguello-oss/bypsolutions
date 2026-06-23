import { copyFileSync, mkdirSync } from "fs";
import { dirname } from "path";

const crmDst = "dist/crm/index.html";
mkdirSync(dirname(crmDst), { recursive: true });
copyFileSync("crm/index.html", crmDst);
copyFileSync("dist/form/form.html", "dist/form/index.html");
console.log("Deploy assets prepared");
