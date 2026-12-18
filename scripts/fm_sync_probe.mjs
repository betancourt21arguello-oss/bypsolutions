import fs from "node:fs";

const envRaw = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const readEnv = (k) =>
  envRaw.split(/\r?\n/).find((l) => l.startsWith(`${k}=`))
    ?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");

const base = readEnv("VITE_SUPABASE_URL").replace(/\/+$/, "");
const ANON = readEnv("VITE_SUPABASE_ANON_KEY");
const SECRET = readEnv("FIELD_MOTION_SYNC_SECRET");
const days = process.argv[2] ? Number(process.argv[2]) : null;

const body = days ? { action: "sync", days } : { action: "sync" };
const r = await fetch(`${base}/functions/v1/fieldmotion-sync`, {
  method: "POST",
  headers: {
    apikey: ANON,
    Authorization: `Bearer ${ANON}`,
    "Content-Type": "application/json",
    "x-sync-secret": SECRET,
  },
  body: JSON.stringify(body),
});
const text = await r.text();
console.log("HTTP", r.status);
console.log(text.slice(0, 4000));
