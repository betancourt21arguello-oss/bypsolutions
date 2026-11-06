// E2E en vivo de la migracion 00066: llama al RPC submit_application de
// PRODUCCION con las claves step8, verifica que la fila las guardo y la
// borra (no dejar basura en recruits).
//
// Por que anon y no service role para el alta: asi se prueba exactamente el
// camino que recorre el formulario real (rol anon + GRANT del RPC).
//
// Uso: node scripts/_e2e_step8_live.mjs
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

const URL_ = env.VITE_SUPABASE_URL;
const ANON = env.VITE_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !ANON || !SERVICE) {
  console.error("Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY en .env");
  process.exit(1);
}

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const ts = Date.now();
const creados = [];

// Timeout en TODA llamada: sin el, un pool saturado deje el proceso colgado
// para siempre (le paso al primer intento de este script). Signal fresco por
// llamada: uno solo compartido expiraria a los 20s del proceso entero.
const to = () => ({ signal: AbortSignal.timeout(20000) });

// Limpieza previa: si un intento anterior murio a medio camino, borra sus
// filas para no acumular basura con el prefijo E2E STEP8.
// Limpieza previa: la fila que dejo colgado el primer intento (id conocido).
// NO se busca por full_name con LIKE: sin indice en esa columna el scan tarda
// mas que el timeout del fetch y el script se muere antes de empezar.
const PENDIENTES = ["96c9e4c4-2657-48e7-88ee-69b8151c00af"];
const preLimpieza = async () => {
  console.log("paso: preLimpieza");
  let n = 0;
  for (const id of PENDIENTES) {
    const r = await fetch(`${URL_}/rest/v1/recruits?id=eq.${id}`, {
      method: "DELETE",
      headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
      ...to(),
    });
    if (r.ok) n++;
  }
  if (n) console.log(`limpieza previa: ${n} fila(s) de intentos anteriores`);
};

// --- 1. Alta como la hace el formulario (rol anon) --------------------------
const alta = async (p_data) => {
  console.log(`paso: alta (${p_data.full_name})`);
  let ultimo;
  for (let intento = 0; intento < 3; intento++) {
    let text = "";
    let status = 0;
    try {
      const r = await fetch(`${URL_}/rest/v1/rpc/submit_application`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${ANON}` },
        body: JSON.stringify({ p_data }),
        ...to(),
      });
      status = r.status;
      text = await r.text();
      if (r.ok) return JSON.parse(text);
    } catch (e) {
      // AbortError (timeout del fetch): tambien es reintentable.
      ultimo = `fetch: ${e?.message ?? e}`;
      await new Promise((res) => setTimeout(res, 3000));
      continue;
    }
    ultimo = `RPC HTTP ${status}: ${text.slice(0, 500)}`;
    // PGRST003/504 = pool de conexiones saturado: es transitorio, se reintenta.
    if (status !== 504 && !text.includes("PGRST003")) break;
    await new Promise((res) => setTimeout(res, 3000));
  }
  throw new Error(ultimo);
};

const leer = async (id) => {
  console.log(`paso: leer ${id}`);
  const r = await fetch(`${URL_}/rest/v1/recruits?id=eq.${id}&select=step8_like_rating,step8_info_viewed,full_name,empowerlink_registration_status`, {
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
    ...to(),
  });
  if (!r.ok) throw new Error(`select HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return (await r.json())[0] ?? null;
};

const borrar = async (id) => {
  const r = await fetch(`${URL_}/rest/v1/recruits?id=eq.${id}`, {
    method: "DELETE",
    headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}` },
    ...to(),
  });
  if (!r.ok) throw new Error(`delete HTTP ${r.status}`);
};

try {
  // Si la limpieza falla no se aborta el E2E: lo importante es el RPC.
  await preLimpieza().catch((e) => console.log(`aviso: preLimpieza fallo (${e.message}), se continua`));

  // Candidato que respondio 9 y entro al link.
  const idCon = await alta({
    full_name: `E2E STEP8 CON DATOS ${ts}`,
    email: `e2e.step8.${ts}@test.local`,
    adult_confirmed: true,
    empowerlink_consent_accepted: true,
    empowerlink_commitment_accepted: true,
    daily_checkin_accepted: true,
    step8_like_rating: 9,
    step8_info_viewed: true,
    ip_address: "127.0.0.1",
    user_agent: "e2e-step8",
  });
  creados.push(idCon);
  ok("RPC devuelve uuid", typeof idCon === "string" && idCon.length === 36, String(idCon));

  const con = await leer(idCon);
  ok("fila existe en produccion", Boolean(con));
  ok("step8_like_rating = 9", con?.step8_like_rating === 9, String(con?.step8_like_rating));
  ok("step8_info_viewed = true", con?.step8_info_viewed === true, String(con?.step8_info_viewed));
  ok("los tres consentimientos -> awaiting_user_form",
    con?.empowerlink_registration_status === "awaiting_user_form",
    String(con?.empowerlink_registration_status));

  // Candidato sin respuesta: JSON null explicito (asi manda el frontend).
  const idNulo = await alta({
    full_name: `E2E STEP8 SIN RATING ${ts}`,
    email: `e2e.step8null.${ts}@test.local`,
    adult_confirmed: true,
    empowerlink_consent_accepted: true,
    empowerlink_commitment_accepted: true,
    daily_checkin_accepted: true,
    step8_like_rating: null,
    step8_info_viewed: false,
  });
  creados.push(idNulo);
  const nulo = await leer(idNulo);
  ok("JSON null -> rating NULL", nulo?.step8_like_rating === null, String(nulo?.step8_like_rating));
  ok("sin click -> info_viewed false", nulo?.step8_info_viewed === false, String(nulo?.step8_info_viewed));

  // Cliente viejo: payload sin las claves step8.
  const idViejo = await alta({
    full_name: `E2E STEP8 CLIENTE VIEJO ${ts}`,
    email: `e2e.step8old.${ts}@test.local`,
    adult_confirmed: true,
  });
  creados.push(idViejo);
  const viejo = await leer(idViejo);
  ok("clave ausente -> rating NULL", viejo?.step8_like_rating === null, String(viejo?.step8_like_rating));
  ok("clave ausente -> info_viewed false", viejo?.step8_info_viewed === false, String(viejo?.step8_info_viewed));
} catch (e) {
  fallos++;
  console.log(`FAIL  excepcion :: ${e?.message ?? e}`);
} finally {
  for (const id of creados) {
    try {
      await borrar(id);
    } catch (e) {
      console.log(`AVISO: no se pudo borrar ${id}: ${e?.message ?? e}`);
    }
  }
  if (creados.length) console.log(`limpieza: ${creados.length} fila(s) de prueba eliminadas`);
}

console.log(fallos === 0 ? "\nOK: E2E en vivo de la 00066 superado" : `\nERROR: ${fallos} falla(s)`);
process.exit(fallos === 0 ? 0 : 1);
