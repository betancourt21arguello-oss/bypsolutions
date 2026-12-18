/**
 * Dispara el sync de horas FieldMotion (MCP) contra la Edge Function fieldmotion-sync.
 *
 * Uso:
 *   node scripts/sync-fieldmotion-mcp.mjs          # ventana móvil de 30 días (modo cron)
 *   node scripts/sync-fieldmotion-mcp.mjs 120      # backfill día por día (1..180)
 *
 * Variables en .env:
 *   VITE_SUPABASE_URL
 *   VITE_SUPABASE_ANON_KEY
 *   FIELD_MOTION_SYNC_SECRET   (el mismo que `supabase secrets set`)
 */
import fs from "fs";

const envPath = new URL("../.env", import.meta.url);
const envRaw = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
const envLines = envRaw.split(/\r?\n/);
const readEnv = (key) =>
  envLines
    .find((l) => l.startsWith(`${key}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const SUPABASE_URL = readEnv("VITE_SUPABASE_URL");
const ANON_KEY = readEnv("VITE_SUPABASE_ANON_KEY");
const SYNC_SECRET = readEnv("FIELD_MOTION_SYNC_SECRET");
const daysArg = process.argv[2];
const days = daysArg ? Math.min(180, Math.max(1, Math.floor(Number(daysArg) || 31))) : null;

if (!SUPABASE_URL || !ANON_KEY || !SYNC_SECRET) {
  console.error(
    "Faltan VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY o FIELD_MOTION_SYNC_SECRET en .env"
  );
  process.exit(1);
}

const url = `${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/fieldmotion-sync`;

try {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
      "Content-Type": "application/json",
      "x-sync-secret": SYNC_SECRET,
    },
    body: JSON.stringify(days ? { action: "sync", days } : { action: "sync" }),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }

  if (!res.ok || body?.ok === false) {
    console.error(`sync FieldMotion falló (HTTP ${res.status}):`, body);
    process.exit(1);
  }

  console.log(
    `sync FieldMotion OK (${body.mode || "sync"}) · ${body.from}..${body.to} · ` +
      `${body.upserted} filas upserted · ${body.pruned} podadas` +
      (body.rows_fetched != null ? ` · ${body.rows_fetched} filas leídas` : "")
  );
} catch (e) {
  console.error("sync FieldMotion falló:", e instanceof Error ? e.message : e);
  process.exit(1);
}
