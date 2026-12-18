import fs from "node:fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const readEnv = (k) =>
  envRaw.split(/\r?\n/).find((l) => l.startsWith(`${k}=`))
    ?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");

const base = readEnv("VITE_SUPABASE_URL").replace(/\/+$/, "");
const KEY = readEnv("SUPABASE_SERVICE_ROLE_KEY");

const rpc = async (fn, body) => {
  const r = await fetch(`${base}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.text() };
};

const j = (t) => { try { return JSON.parse(t); } catch { return t; } };

const mode = process.argv[2];

if (mode === "rpc") {
  const r = await rpc("get_podio_fieldmotion_daily", { p_dias: 90 });
  const rows = j(r.body);
  console.log("rpc status:", r.status, "rows:", Array.isArray(rows) ? rows.length : typeof rows);
  console.log(JSON.stringify(rows, null, 2).slice(0, 3000));
} else if (mode === "aliases") {
  const r = await fetch(`${base}/rest/v1/eod_agent_aliases?select=minute_email,podio_agent&limit=200`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
  });
  const rows = j(await r.text());
  console.log("aliases:", r.status, rows.length);
  const targets = ["sofiblaza+ninoska@gmail.com", "villegas140577+torin@gmail.com", "hello@bypsolutionsbpo.com"];
  for (const t of targets) {
    console.log(t, "->", rows.find((x) => x.minute_email === t) || "(sin alias)");
  }
  console.log("total aliases:", rows.length);
}
