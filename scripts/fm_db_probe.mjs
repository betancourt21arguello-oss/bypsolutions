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

const mode = process.argv[2] || "summary";

if (mode === "summary") {
  const r = await q(
    "/rest/v1/equipo_fieldmotion?select=email,fecha,approved_hours,pending_hours,rejected_hours,approved_count,pending_count,rejected_count,total_recordings,synced_at&order=fecha.desc&limit=5"
  );
  console.log("recent rows:", r.status, JSON.stringify(j(r.body), null, 2).slice(0, 4000));

  const r2 = await q(
    "/rest/v1/equipo_fieldmotion?select=fecha&order=fecha.asc&limit=1"
  );
  const r3 = await q(
    "/rest/v1/equipo_fieldmotion?select=fecha&order=fecha.desc&limit=1"
  );
  console.log("min/max fecha:", r2.status, j(r2.body), r3.status, j(r3.body));
} else if (mode === "emails") {
  const r = await q(
    "/rest/v1/equipo_fieldmotion?select=email&limit=1"
  );
  const r2 = await q("/rest/v1/equipo_fieldmotion?select=email,fecha,approved_hours&order=fecha.desc&limit=200");
  const rows = j(r2.body);
  console.log("rows:", rows.length);
  const byEmail = new Map();
  for (const r of rows) {
    const k = r.email;
    if (!byEmail.has(k)) byEmail.set(k, { n: 0, horas: 0, dates: [] });
    const e = byEmail.get(k);
    e.n += 1;
    e.horas += Number(r.approved_hours || 0);
    e.dates.push(r.fecha);
  }
  console.log([...byEmail.entries()].map(([k, v]) => `${k} | filas=${v.n} | horas=${v.horas.toFixed(2)} | ${v.dates.slice(0,3).join(',')}...${v.dates.slice(-1)}`).join("\n"));
}
