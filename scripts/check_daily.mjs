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

// Check daily_podio for Florimelda Oct 11-18
const rows = await q(`SELECT nombre, fecha::text AS fecha, horas_del_dia, horas_aprobadas_dia, en_espera_qc FROM public.daily_podio WHERE nombre ILIKE '%Florimelda%' AND fecha >= '2026-10-11' AND fecha <= '2026-10-18' ORDER BY fecha`);
console.log("FLORIMELDA daily_podio Oct 11-18:");
console.log(JSON.stringify(rows, null, 2));
const sumProd = rows.reduce((s, r) => s + Number(r.horas_del_dia || 0), 0);
const sumAprob = rows.reduce((s, r) => s + Number(r.horas_aprobadas_dia || 0), 0);
console.log(`Total producido: ${sumProd}h`);
console.log(`Total aprobado: ${sumAprob}h`);

// Check daily_podio for Richard Oct 11-18
const rows2 = await q(`SELECT nombre, fecha::text AS fecha, horas_del_dia, horas_aprobadas_dia, en_espera_qc FROM public.daily_podio WHERE nombre ILIKE '%Richard Rafael Andrade Pinto%' AND fecha >= '2026-10-11' AND fecha <= '2026-10-18' ORDER BY fecha`);
console.log("\nRICHARD daily_podio Oct 11-18:");
console.log(JSON.stringify(rows2, null, 2));
const sumProd2 = rows2.reduce((s, r) => s + Number(r.horas_del_dia || 0), 0);
const sumAprob2 = rows2.reduce((s, r) => s + Number(r.horas_aprobadas_dia || 0), 0);
console.log(`Total producido: ${sumProd2}h`);
console.log(`Total aprobado: ${sumAprob2}h`);
