import fs from "node:fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const readEnv = (k) =>
  envRaw.split(/\r?\n/).find((l) => l.startsWith(`${k}=`))
    ?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");

const CLIENT_ID = process.env.FM_CLIENT_ID || "c8253129-b911-40ed-8078-80cab77e14a1";
const REFRESH = process.env.FM_REFRESH || "HdPBOzIEitQ_ipx3RAqjKxWR-mRpzzFgne4BZ3iiVFs";

const r = await fetch("https://admin.fieldmotion.ai/mcp/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
  body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: REFRESH, client_id: CLIENT_ID }),
});
const text = await r.text();
if (!r.ok) {
  console.error("REFRESH FAILED", r.status, text.slice(0, 500));
  process.exit(1);
}
const t = JSON.parse(text);
console.log(t.access_token);
if (t.refresh_token && t.refresh_token !== REFRESH) {
  console.error("\nNEW_REFRESH_TOKEN=" + t.refresh_token, { status: 1 });
}
