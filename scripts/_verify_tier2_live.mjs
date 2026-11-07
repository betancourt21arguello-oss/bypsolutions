/**
 * Verificación EN VIVO del flujo Tier 2 contra Supabase.
 *
 * Uso:
 *   $env:TIER2_LIVE="1"
 *   $env:TIER2_LIVE_EMAIL="tu-correo-de-prueba@ejemplo.com"
 *   node scripts/_verify_tier2_live.mjs
 *
 * ¿Por qué opt-in? Porque crea una fila real en `equipo_tier2` y, si se pide,
 * puede tocar el roster de Train Them AI. Nunca debe correr en CI.
 *
 * Qué comprueba:
 *   1. `tier2_lookup_by_cedula` responde.
 *   2. `tier2_start` crea la fila y devuelve id + token.
 *   3. `tier2_update` + `tier2_sign_document` + `tier2_finalize` cierran.
 *   4. `get_podio_equipo` la devuelve con tier = 2 y headmount_propio = true.
 *   5. (Opcional, TIER2_LIVE_EDGE=1) la Edge Function `check` responde.
 *
 * Limpieza: si hay SUPABASE_SERVICE_ROLE_KEY en .env, borra la fila al final.
 * Si no, imprime el id para borrarla a mano.
 */
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

if (process.env.TIER2_LIVE !== "1") {
  console.log("SKIP: define TIER2_LIVE=1 para ejecutar la verificación real.");
  process.exit(0);
}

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

const SUPA_URL = readEnv("VITE_SUPABASE_URL");
const ANON = readEnv("VITE_SUPABASE_ANON_KEY");
const SERVICE = readEnv("SUPABASE_SERVICE_ROLE_KEY");
const EMAIL = process.env.TIER2_LIVE_EMAIL;
const CEDULA = process.env.TIER2_LIVE_CEDULA || "99999999";
const RUN_EDGE = process.env.TIER2_LIVE_EDGE === "1";

if (!SUPA_URL || !ANON) {
  console.error("Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en .env");
  process.exit(1);
}
if (!EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(EMAIL)) {
  console.error("Define TIER2_LIVE_EMAIL con un correo de prueba válido.");
  process.exit(1);
}

const db = createClient(SUPA_URL, ANON, { auth: { persistSession: false } });

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const lookup = await db.rpc("tier2_lookup_by_cedula", { p_id_number: `V-${CEDULA}` });
ok("lookup responde", !lookup.error, lookup.error?.message);

const start = await db.rpc("tier2_start", {
  p_id_number: `V-${CEDULA}`,
  p_email: EMAIL,
  p_recruiter_id: null,
  p_reclutador_alias: "live-test",
  p_supervisor: "Live Test",
});
const st = start.data || {};
ok("start crea/reanuda", !start.error && st.ok === true, start.error?.message || JSON.stringify(st));

if (!st.id || !st.token) {
  console.error("\nNo se pudo obtener id/token (quizá la cédula ya está completa).");
  process.exit(1);
}

const id = st.id;
const token = st.token;

const upd = await db.rpc("tier2_update", {
  p_id: id,
  p_token: token,
  p_data: {
    full_name: "Live Test Tier Dos",
    whatsapp: "+58 414 000 0000",
    birth_date: "1990-01-01",
    adult_confirmed: true,
    address: "Dirección de prueba",
    estado: "Miranda",
    municipio: "Chacao",
    parroquia: "Chacao",
    environment_type: "domestic",
    headmount_propio: true,
    payment_skipped: true,
  },
});
ok("update guarda datos", !upd.error && upd.data?.ok === true, upd.error?.message || JSON.stringify(upd.data));

const sign = await db.rpc("tier2_sign_document", {
  p_id: id,
  p_token: token,
  p_document: "acuerdo",
  p_pdf_path: `${id}/live-acuerdo.pdf`,
  p_signature_path: `${id}/live-firma.png`,
  p_version: "acuerdo-participacion-v1",
  p_sha256: "live-test",
});
ok("sign guarda el acuerdo", !sign.error && sign.data?.ok === true, sign.error?.message || JSON.stringify(sign.data));

const fin = await db.rpc("tier2_finalize", { p_id: id, p_token: token });
ok("finalize cierra", !fin.error && fin.data?.ok === true, fin.error?.message || JSON.stringify(fin.data));

const eq = await db.rpc("get_podio_equipo");
const fila = (eq.data || []).find(
  (m) => String(m.email || "").toLowerCase() === EMAIL.toLowerCase()
);
ok("get_podio_equipo devuelve la fila", Boolean(fila), eq.error?.message);
if (fila) {
  ok("tier = 2", fila.tier === 2, String(fila.tier));
  ok("headmount_propio = true", fila.headmount_propio === true);
}

if (RUN_EDGE) {
  const edge = await db.functions.invoke("tier2-partner", {
    body: { action: "check", application_id: id, token },
  });
  ok("edge check responde", !edge.error, edge.error?.message || JSON.stringify(edge.data));
}

if (SERVICE) {
  try {
    const admin = createClient(SUPA_URL, SERVICE, { auth: { persistSession: false } });
    const del = await admin.from("equipo_tier2").delete().eq("id", id);
    ok("limpieza: fila de prueba borrada", !del.error, del.error?.message);
  } catch (e) {
    console.warn("No se pudo limpiar la fila:", e.message);
  }
} else {
  console.log(`\nSin SUPABASE_SERVICE_ROLE_KEY: borra a mano la fila ${id}`);
}

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
