import fs from "fs";
const repo = "D:\\crm byp solutions";
const envRaw = fs.readFileSync(repo + "\\.env", "utf8").replace(/^\uFEFF/, "");
const readEnv = (key) =>
  envRaw.split(/\r?\n/).find((l) => l.startsWith(key + "="))?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
const TOKEN = readEnv("SUPABASE_ACCESS_TOKEN");
const REF = (readEnv("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];
const API = `https://api.supabase.com/v1/projects/${REF}/database/query`;

async function q(sql) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 500)}`);
  return JSON.parse(txt);
}

// Check podio_semanal for Florimelda week ending 2026-10-18
const rows = await q(`SELECT nombre, semana, fecha_inicio, fecha_fin, horas_aprobadas, horas_producidas, horas_en_espera_qc FROM public.podio_semanal WHERE nombre ILIKE '%Florimelda%' AND semana >= '2026-10-04' ORDER BY semana DESC`);
console.log(JSON.stringify(rows, null, 2));
