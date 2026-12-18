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

const r = await q(
  "/rest/v1/equipo_fieldmotion?select=email,fecha,approved_hours,pending_hours,rejected_hours,approved_count,pending_count,rejected_count,total_recordings,synced_at&order=fecha,email&limit=1000"
);
const rows = j(r.body);
console.log("rows:", rows.length);

const byEmail = new Map();
for (const r of rows) {
  const k = r.email;
  if (!byEmail.has(k)) byEmail.set(k, { n: 0, app: 0, pend: 0, rej: 0, dates: new Set(), first: null, last: null });
  const e = byEmail.get(k);
  e.n += 1;
  e.app += Number(r.approved_hours || 0);
  e.pend += Number(r.pending_hours || 0);
  e.rej += Number(r.rejected_hours || 0);
  e.dates.add(r.fecha);
  if (!e.first || r.fecha < e.first) e.first = r.fecha;
  if (!e.last || r.fecha > e.last) e.last = r.fecha;
}
console.log("emails:", byEmail.size);
for (const [k, v] of byEmail) {
  console.log(`${k} | filas=${v.n} | dias=${v.dates.size} | aprobadas=${v.app.toFixed(2)} | pend=${v.pend.toFixed(2)} | rech=${v.rej.toFixed(2)} | ${v.first}..${v.last}`);
}
console.log("TOTAL approved hours:", rows.reduce((s, r) => s + Number(r.approved_hours || 0), 0).toFixed(2));
