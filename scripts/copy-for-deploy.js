import { copyFileSync, mkdirSync } from "fs";
import { dirname } from "path";

const crmDst = "dist/crm/index.html";
const invoiceDst = "dist/invoice/index.html";
mkdirSync(dirname(crmDst), { recursive: true });
mkdirSync(dirname(invoiceDst), { recursive: true });
copyFileSync("crm/index.html", crmDst);
copyFileSync("invoice/index.html", invoiceDst);
copyFileSync("dist/form/form.html", "dist/form/index.html");
console.log("Deploy assets prepared");
