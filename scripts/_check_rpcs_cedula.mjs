/**
 * Verifica que los RPC del flujo de postulacion existan en produccion y que
 * respondan como anon (el rol con el que navega el candidato).
 *
 * No escribe nada: solo llama cada RPC con datos que no van a existir, para
 * confirmar que la funcion esta desplegada y que no hay error de permisos.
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

const U = g("VITE_SUPABASE_URL");
const ANON = g("VITE_SUPABASE_ANON_KEY");
const SVC = g("SUPABASE_SERVICE_ROLE_KEY");

if (!U || !ANON) {
  console.error("Falta VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en .env");
  process.exit(1);
}

const hAnon = {
  apikey: ANON,
  Authorization: `Bearer ${ANON}`,
  "Content-Type": "application/json",
};
const hSvc = {
  apikey: SVC,
  Authorization: `Bearer ${SVC}`,
  "Content-Type": "application/json",
};

async function rpc(label, name, body, headers = hAnon) {
  const r = await fetch(`${U}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  if (!r.ok) {
    console.log(`FALLA  ${label.padEnd(34)} ${r.status} ${txt.slice(0, 160)}`);
    return { ok: false, code: r.status, body: txt };
  }
  let data = null;
  try {
    data = JSON.parse(txt);
  } catch {
    /* texto plano */
  }
  const n = Array.isArray(data) ? data.length : 1;
  console.log(`OK     ${label.padEnd(34)} filas=${n}`);
  return { ok: true, data };
}

console.log(`Supabase: ${U}\n`);

const CEDULA_FICTICIA = "V-99999999";
const EMAIL_FICTICIO = "verificacion.rpc.inexistente@example.com";

console.log("--- RPCs del flujo de postulacion (rol ANON) ---");
await rpc("get_recruit_by_cedula", "get_recruit_by_cedula", { p_id_number: CEDULA_FICTICIA });
await rpc("get_recruit_by_email", "get_recruit_by_email", { p_email: EMAIL_FICTICIO });
await rpc("get_recruit_by_id (referido)", "get_recruit_by_id", {
  p_id: "00000000-0000-0000-0000-000000000000",
});
await rpc("search_recruits (referido)", "search_recruits", { p_query: "zzz_inexistente_zzz" });
await rpc("get_recruiter_by_alias", "get_recruiter_by_alias", { p_alias: "daniela" });
await rpc("get_empowerlink_registration_status", "get_empowerlink_registration_status", {
  p_id: "00000000-0000-0000-0000-000000000000",
});

console.log("\n--- Restricciones y columnas ---");
const cols = await fetch(`${U}/rest/v1/recruits?select=*&limit=1`, { headers: hSvc });
if (cols.ok) {
  const rows = await cols.json();
  if (rows.length) {
    console.log("columnas en recruits:");
    console.log("  " + Object.keys(rows[0]).sort().join(", "));
  } else {
    // Tabla vacia: no hay forma de leer el esquema por REST. Se reporta igual.
    console.log("recruits esta vacia; no se pudo leer el esquema por REST.");
  }
} else {
  console.log(`no se pudo leer recruits: ${cols.status}`);
}

const rls = await fetch(`${U}/rest/v1/recruits?select=id&limit=1`, { headers: hAnon });
console.log(`\nlectura anon de recruits (debe dar 0 filas o 401/403): ${rls.status}`);

const uniq = await fetch(`${U}/rest/v1/recruits?select=id_number&limit=1`, { headers: hSvc });
console.log(`columna id_number consultable: ${uniq.status}`);
