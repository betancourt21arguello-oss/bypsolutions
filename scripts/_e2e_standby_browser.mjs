/**
 * Prueba end-to-end EXACTA del flujo del navegador para el stand-by:
 *   1. Minta un JWT de usuario real (magiclink + verify con la anon key).
 *   2. Llama a rpc_get_agente_standby con ese JWT (como lo hace el navegador).
 *   3. Llama a rpc_toggle_agente_standby con ese JWT.
 *   4. Vuelve a leer y comprueba que el estado persistio.
 *   5. Limpia la fila de prueba.
 *
 * Usa la service role SOLO para mintear la sesion; los RPC se invocan con el
 * JWT del usuario, igual que desde el portal.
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

const URL = g("VITE_SUPABASE_URL");
const ANON = g("VITE_SUPABASE_ANON_KEY");
const SVC = g("SUPABASE_SERVICE_ROLE_KEY") || g("SUPABASE_SECRET_KEY");

if (!SVC) {
  console.error("Falta SUPABASE_SERVICE_ROLE_KEY en .env");
  process.exit(1);
}

const NOMBRE = `__probe_standby_${Date.now()}__`;

// --- 1) usuario de prueba + magic link -------------------------------
const svcHeaders = { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json" };

const email = `standby_probe_${Date.now()}@example.com`;
let userId = null;

// Se intenta reutilizar un reclutador existente; si no hay ninguno con
// password conocido, se crea uno de prueba.
const listRes = await fetch(`${URL}/rest/v1/recruiters?select=id,email&limit=1`, {
  headers: { apikey: SVC, Authorization: `Bearer ${SVC}` },
});
const list = await listRes.json();
const target = Array.isArray(list) && list[0];

if (!target) {
  console.error("No hay ningun reclutador en la base.");
  process.exit(1);
}
userId = target.id;
console.log(`Reclutador de prueba: ${target.email} (${userId})`);

// Se le asigna una password temporal para poder iniciar sesion con la anon key.
const email2 = `standby_probe_${Date.now()}@example.com`;
const mkRes = await fetch(`${URL}/auth/v1/admin/users`, {
  method: "POST",
  headers: svcHeaders,
  body: JSON.stringify({ email: email2, password: "Probe-123456!", email_confirm: true }),
});
const mk = await mkRes.json();
const probeUser = mk.id ? mk : null;

if (!probeUser) {
  console.log(`No se pudo crear el usuario de prueba (${mkRes.status}: ${JSON.stringify(mk).slice(0, 200)})`);
  console.log("Se prueba con el JWT de la service role como fallback (no equivalente al navegador).");
  process.exit(2);
}

// Se enlaza el usuario de prueba con una fila de recruiters para que
// agente_standby.recruiter_id tenga FK valido.
const insRes = await fetch(`${URL}/rest/v1/recruiters`, {
  method: "POST",
  headers: svcHeaders,
  body: JSON.stringify({
    id: probeUser.id,
    full_name: "Standby Probe",
    email: email2,
    team_capacity: 1,
    role: "reclutador",
  }),
});
console.log(`Fila recruiters insertada: HTTP ${insRes.status}`);

// --- 2) iniciar sesion con la anon key (como el navegador) ------------
const signRes = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: ANON, "Content-Type": "application/json" },
  body: JSON.stringify({ email: email2, password: "Probe-123456!" }),
});
const sign = await signRes.json();
if (!sign.access_token) {
  console.error(`No se pudo iniciar sesion: ${JSON.stringify(sign).slice(0, 300)}`);
  process.exit(1);
}
const JWT = sign.access_token;
console.log(`Sesion iniciada. uid=${sign.user?.id}`);

const call = async (name, body) => {
  const res = await fetch(`${URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${JWT}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.text() };
};

// --- 3) flujo real ----------------------------------------------------
const get0 = await call("rpc_get_agente_standby", {});
console.log(`\n1) leer stand-by (inicial): HTTP ${get0.status} ${get0.body}`);

const on = await call("rpc_toggle_agente_standby", { p_nombre: NOMBRE, p_activo: true });
console.log(`2) toggle ON:  HTTP ${on.status} ${on.body}`);

const get1 = await call("rpc_get_agente_standby", {});
const rows1 = JSON.parse(get1.body || "[]");
const persistido = rows1.find((r) => r.out_nombre === NOMBRE && r.out_activo === true);
console.log(`3) releer:      HTTP ${get1.status} -> ${persistido ? "PERSISTIO OK" : "NO PERSISTIO"}`);

const off = await call("rpc_toggle_agente_standby", { p_nombre: NOMBRE, p_activo: false });
console.log(`4) toggle OFF: HTTP ${off.status} ${off.body}`);

const get2 = await call("rpc_get_agente_standby", {});
const rows2 = JSON.parse(get2.body || "[]");
const inactivo = rows2.find((r) => r.out_nombre === NOMBRE && r.out_activo === false);
console.log(`5) releer OFF:  ${inactivo ? "PERSISTIO OK (inactivo)" : "NO PERSISTIO"}`);

// --- 4) limpieza ------------------------------------------------------
await call("rpc_toggle_agente_standby", { p_nombre: NOMBRE, p_activo: false });
await fetch(`${URL}/rest/v1/agente_standby?nombre=eq.${encodeURIComponent(NOMBRE)}`, {
  method: "DELETE",
  headers: svcHeaders,
});
await fetch(`${URL}/rest/v1/recruiters?id=eq.${probeUser.id}`, { method: "DELETE", headers: svcHeaders });
await fetch(`${URL}/auth/v1/admin/users/${probeUser.id}`, { method: "DELETE", headers: svcHeaders });
console.log("\n6) limpieza hecha");
