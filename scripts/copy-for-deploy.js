import { copyFileSync, mkdirSync } from "fs";
import { dirname } from "path";

const crmDst = "dist/crm/index.html";
const adminDst = "dist/crm/admin/index.html";
const invoiceDst = "dist/invoice/index.html";
mkdirSync(dirname(crmDst), { recursive: true });
mkdirSync(dirname(adminDst), { recursive: true });
mkdirSync(dirname(invoiceDst), { recursive: true });
copyFileSync("crm/index.html", crmDst);
copyFileSync("crm/admin/index.html", adminDst);
copyFileSync("invoice/index.html", invoiceDst);
copyFileSync("dist/form/form.html", "dist/form/index.html");
console.log("Deploy assets prepared");
