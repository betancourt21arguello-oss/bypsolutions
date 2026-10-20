/**
 * Comprueba que los RPC de stand-by esten visibles en la cache de esquema de
 * PostgREST con la ANON key (la que usa el navegador). Si PostgREST aun no
 * conoce la funcion, el navegador recibe PGRST202 y el stand-by no persiste.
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

async function rpc(name, body) {
  const res = await fetch(`${URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body ?? {}),
  });
  return { status: res.status, body: (await res.text()).slice(0, 300) };
}

for (const [name, body] of [
  ["rpc_get_agente_standby", {}],
  ["rpc_toggle_agente_standby", { p_nombre: "__probe__", p_activo: true }],
]) {
  const r = await rpc(name, body);
  const pgrst202 = r.body.includes("PGRST202") || r.body.includes("Could not find the function");
  const sinSesion = r.body.includes("No autenticado");
  console.log(`${name}: HTTP ${r.status}`);
  console.log(`   ${r.body}`);
  console.log(
    `   -> ${pgrst202 ? "FALLO: PostgREST no conoce la funcion" : sinSesion ? "OK: existe y exige sesion" : "OK: existe"}`,
  );
  console.log();
}
