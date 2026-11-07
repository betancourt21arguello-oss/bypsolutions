/**
 * Prueba funcional de los RPC de stand-by simulando el contexto de un
 * reclutador autenticado (request.jwt.claim.sub), sin tocar datos reales
 * de otros usuarios: usa un nombre de agente de prueba y lo borra al final.
 *
 * Uso: node scripts/_test_standby_rpcs.mjs
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(k + "="))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const TOKEN = g("SUPABASE_ACCESS_TOKEN");
const REF = (g("VITE_SUPABASE_URL").match(/https?:\/\/([a-z0-9]+)\./) || [])[1];

async function query(q) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: q }),
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 1200)}`);
  return txt;
}

const UID = "29a10b2f-2750-46f9-9ce8-125103c0c6fe";
const NOMBRE = "__test_standby_zzz__";

function ok(cond, msg) {
  console.log(`${cond ? "  ok  " : "  FAIL"} ${msg}`);
  if (!cond) process.exitCode = 1;
}

// El contexto de autenticacion vive en la sesion, asi que va en un solo query.
const AUTH = `select set_config('request.jwt.claim.sub', '${UID}', false);`;

const pasos = [
  [
    "1) toggle ON",
    `${AUTH}
     select out_activo, out_nombre, out_recruiter_id::text as uid
       from public.rpc_toggle_agente_standby('${NOMBRE}', true);`,
  ],
  [
    "2) leer (debe traer 1 fila activa)",
    `${AUTH}
     select count(*)::int as filas, bool_and(out_activo) as todas_activas
       from public.rpc_get_agente_standby() where out_nombre = '${NOMBRE}';`,
  ],
  [
    "3) toggle OFF (reactivar)",
    `${AUTH}
     select out_activo from public.rpc_toggle_agente_standby('${NOMBRE}', false);`,
  ],
  [
    "4) releer (1 fila, inactiva)",
    `${AUTH}
     select count(*)::int as filas, bool_and(out_activo) as todas_activas
       from public.rpc_get_agente_standby() where out_nombre = '${NOMBRE}';`,
  ],
  [
    "5) RLS: filas de otro reclutador no visibles",
    `${AUTH}
     select count(*)::int as filas_visibles
       from public.agente_standby where recruiter_id <> '${UID}'::uuid;`,
  ],
  [
    "6) limpieza",
    `with d as (
       delete from public.agente_standby where nombre = '${NOMBRE}' returning 1
     )
     select count(*)::int as borradas from d;`,
  ],
];

for (const [titulo, sql] of pasos) {
  const out = await query(sql);
  const line = out.split("\n").filter(Boolean).slice(-1)[0] || out;
  console.log(`${titulo}\n   ${line}`);
}
