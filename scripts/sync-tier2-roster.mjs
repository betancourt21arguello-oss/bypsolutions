/**
 * Dispara el sync de horas Tier 2 contra la Edge Function tier2-partner.
 *
 * Uso:
 *   node scripts/sync-tier2-roster.mjs
 *
 * Variables en .env:
 *   VITE_SUPABASE_URL        (ya existe)
 *   VITE_SUPABASE_ANON_KEY   (ya existe)
 *   TTAI_SYNC_SECRET         (el mismo que `supabase secrets set`)
 *
 * El secret NO viaja al navegador: este script corre en la máquina/servidor y
 * la Edge Function lo compara con el header x-sync-secret.
 *
 * Para programarlo en GitHub Actions/cron local:
 *   12 * * * * cd /ruta && node scripts/sync-tier2-roster.mjs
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
const SYNC_SECRET = readEnv("TTAI_SYNC_SECRET");

if (!SUPABASE_URL || !ANON_KEY || !SYNC_SECRET) {
  console.error(
    "Faltan VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY o TTAI_SYNC_SECRET en .env"
  );
  process.exit(1);
}

const url = `${SUPABASE_URL.replace(/\/+$/, "")}/functions/v1/tier2-partner`;

try {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
      "Content-Type": "application/json",
      "x-sync-secret": SYNC_SECRET,
    },
    body: JSON.stringify({ action: "sync" }),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }

  if (!res.ok || body?.ok === false) {
    console.error(`sync falló (HTTP ${res.status}):`, body);
    process.exit(1);
  }

  console.log(
    `sync OK · ${body.updated} registros actualizados · ${body.skipped} del roster sin registro` +
      (body.daily_synced != null ? ` · ${body.daily_synced} con snapshots diarios` : "") +
      (Array.isArray(body.errors) && body.errors.length
        ? ` · ${body.errors.length} errores de horas`
        : "")
  );
  if (Array.isArray(body.errors) && body.errors.length) {
    console.error(body.errors.join("\n"));
  }
} catch (e) {
  console.error("sync falló:", e instanceof Error ? e.message : e);
  process.exit(1);
}
