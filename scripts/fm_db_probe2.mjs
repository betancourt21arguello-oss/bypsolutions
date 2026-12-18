import fs from "node:fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const readEnv = (k) =>
  envRaw.split(/\r?\n/).find((l) => l.startsWith(`${k}=`))
    ?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");

const base = readEnv("VITE_SUPABASE_URL").replace(/\/+$/, "");
const KEY = readEnv("SUPABASE_SERVICE_ROLE_KEY");

const q = async (path) => {
  const r = await fetch(`${base}${path}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  });
  return { status: r.status, body: await r.text() };
};

const j = (t) => { try { return JSON.parse(t); } catch { return t; } };

const mode = process.argv[2] || "cron";

if (mode === "cron") {
  const r = await q("/rest/v1/cron/job?select=id,jobname,schedule,active,description");
  console.log("cron jobs:", r.status);
  console.log(JSON.stringify(j(r.body), null, 2));
} else if (mode === "secrets") {
  const r = await q("/rest/v1/vault/secrets?select=name,created_at");
  console.log("vault secrets:", r.status);
  console.log(JSON.stringify(j(r.body), null, 2));
} else if (mode === "tables") {
  const r = await q("/rest/v1/rpc/get_podio_fieldmotion_daily", {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_dias: 90 }),
  });
  console.log("rpc:", r.status, String(r.body).slice(0, 1000));
}
