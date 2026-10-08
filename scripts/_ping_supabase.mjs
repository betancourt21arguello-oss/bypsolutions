// Ping rapido de diagnostico: cuanto tarda un select por PK y el RPC de alta.
// Para cortar de raiz "esta todo colgado" vs "solo el LIKE sin indice".
// Uso: node scripts/_ping_supabase.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  fs.readFileSync(path.join(RAIZ, ".env"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")])
);

const cronometro = async (nombre, fn) => {
  const t = Date.now();
  try {
    const detalle = await fn();
    console.log(`${nombre}: OK en ${Date.now() - t} ms ${detalle ?? ""}`);
  } catch (e) {
    console.log(`${nombre}: FALLO en ${Date.now() - t} ms :: ${e?.message ?? e}`);
  }
};

await cronometro("select PK (service)", async () => {
  const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/recruits?select=id&limit=1`, {
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
    signal: AbortSignal.timeout(25000),
  });
  return `HTTP ${r.status}`;
});

await cronometro("rpc submit (anon)", async () => {
  const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/submit_application`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: env.VITE_SUPABASE_ANON_KEY, authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` },
    body: JSON.stringify({ p_data: { full_name: `PING ${Date.now()}` } }),
    signal: AbortSignal.timeout(25000),
  });
  const text = await r.text();
  // Borra la fila de prueba: el ping no deja rastro en recruits.
  if (r.ok) {
    const del = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/recruits?id=eq.${JSON.parse(text)}`, {
      method: "DELETE",
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
      signal: AbortSignal.timeout(25000),
    }).catch((e) => e);
    if (del instanceof Error) console.log(`  AVISO: no se pudo borrar la fila de prueba (${JSON.parse(text)}): ${del.message}`);
  }
  return `HTTP ${r.status} ${text.slice(0, 120)}`;
});

process.exit(0);
