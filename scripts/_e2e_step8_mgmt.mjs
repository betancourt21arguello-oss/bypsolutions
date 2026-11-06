// E2E en vivo de la 00066 por la via de la Management API.
//
// POR QUE NO POR REST: otra carga (RPC con p_dias) esta saturando el pool de
// PostgREST y todo select/alta por REST muere en el timeout. La Management API
// usa un camino de conexion distinto y responde en ~1s. Ademas el camino anon
// de REST ya quedo comprobado en vivo (corrio antes del saturamiento: devolvio
// uuid y la fila tenia rating 9 / info_viewed true).
//
// Limpia siempre detras: borra lo que crea y cualquier resto de intentos
// anteriores (prefijos E2E STEP8 / PING).
//
// Uso: node scripts/_e2e_step8_mgmt.mjs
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

const REF = env.VITE_SUPABASE_URL.replace("https://", "").replace(".supabase.co", "");
const API = `https://api.supabase.com/v1/projects/${REF}/database/query`;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const sql = async (query) => {
  const r = await fetch(API, {
    method: "POST",
    headers: { authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ query }),
    signal: AbortSignal.timeout(30000),
  });
  if (!r.ok) throw new Error(`mgmt HTTP ${r.status}: ${(await r.text()).slice(0, 500)}`);
  return r.json();
};


// jsonb como literal SQL de UNA sola comilla: JSON.stringify da dobles comillas,
// que en SQL son identificadores y revientan con syntax error near "full_name".
const j = (obj) => `'${JSON.stringify(obj).replace(/'/g, "''")}'::jsonb`;
const ts = Date.now();
const creados = [];

try {
  // --- 0. Limpieza de restos de intentos anteriores -------------------------
  const restos = await sql(
    `DELETE FROM public.recruits
      WHERE full_name LIKE 'E2E STEP8%' OR full_name LIKE 'PING %'
      RETURNING id`
  );
  if (Array.isArray(restos) && restos.length) {
    console.log(`limpieza previa: ${restos.length} fila(s) de intentos anteriores`);
  }


  // --- 1. Alta con datos (el caso tipico del formulario) --------------------
  const con = await sql(
    `SELECT public.submit_application(${j({
      full_name: `E2E STEP8 CON DATOS ${ts}`,
      email: `e2e.step8.${ts}@test.local`,
      adult_confirmed: true,
      empowerlink_consent_accepted: true,
      empowerlink_commitment_accepted: true,
      daily_checkin_accepted: true,
      step8_like_rating: 9,
      step8_info_viewed: true,
    })}::jsonb) AS id`
  );
  const idCon = con[0]?.id;
  creados.push(idCon);
  ok("RPC devuelve uuid", typeof idCon === "string" && idCon.length === 36, String(idCon));

  const f1 = (await sql(
    `SELECT step8_like_rating AS rating, step8_info_viewed AS vio,
            empowerlink_registration_status AS estado
       FROM public.recruits WHERE id = '${idCon}'`
  ))[0];
  ok("step8_like_rating = 9", f1?.rating === 9, String(f1?.rating));
  ok("step8_info_viewed = true", f1?.vio === true, String(f1?.vio));
  ok("tres consentimientos -> awaiting_user_form",
    f1?.estado === "awaiting_user_form", String(f1?.estado));

  // --- 2. JSON null explicito (asi responde el frontend "sin respuesta") -----
  const idNulo = (await sql(
    `SELECT public.submit_application(${j({
      full_name: `E2E STEP8 SIN RATING ${ts}`,
      adult_confirmed: true,
      empowerlink_consent_accepted: true,
      empowerlink_commitment_accepted: true,
      daily_checkin_accepted: true,
      step8_like_rating: null,
      step8_info_viewed: false,
    })}::jsonb) AS id`
  ))[0]?.id;
  creados.push(idNulo);
  const f2 = (await sql(
    `SELECT step8_like_rating AS rating, step8_info_viewed AS vio
       FROM public.recruits WHERE id = '${idNulo}'`
  ))[0];
  ok("JSON null -> rating NULL", f2?.rating === null, String(f2?.rating));
  ok("sin click -> info_viewed false", f2?.vio === false, String(f2?.vio));

  // --- 3. Cliente viejo: payload sin las claves step8 ------------------------
  const idViejo = (await sql(
    `SELECT public.submit_application(${j({
      full_name: `E2E STEP8 CLIENTE VIEJO ${ts}`,
      adult_confirmed: true,
    })}::jsonb) AS id`
  ))[0]?.id;
  creados.push(idViejo);
  const f3 = (await sql(
    `SELECT step8_like_rating AS rating, step8_info_viewed AS vio
       FROM public.recruits WHERE id = '${idViejo}'`
  ))[0];
  ok("clave ausente -> rating NULL", f3?.rating === null, String(f3?.rating));
  ok("clave ausente -> info_viewed false", f3?.vio === false, String(f3?.vio));

  // --- Bonus: extremo superior de la escala ----------------------------------
  const idDiez = (await sql(
    `SELECT public.submit_application(${j({
      full_name: `E2E STEP8 MAXIMO ${ts}`,
      adult_confirmed: true,
      step8_like_rating: 10,
      step8_info_viewed: true,
    })}::jsonb) AS id`
  ))[0]?.id;
  creados.push(idDiez);
  const f4 = (await sql(
    `SELECT step8_like_rating AS rating FROM public.recruits WHERE id = '${idDiez}'`
  ))[0];
  ok("rating 10 se guarda", f4?.rating === 10, String(f4?.rating));
} catch (e) {
  fallos++;
  console.log(`FAIL  excepcion :: ${e?.message ?? e}`);
} finally {
  // Siempre deja recruits limpio, aunque algo falle a medio camino.
  try {
    const ids = creados.filter(Boolean).map((id) => `'${id}'`).join(",");
    const donde = [
      ids && `id IN (${ids})`,
      `full_name LIKE 'E2E STEP8%'`,
      `full_name LIKE 'PING %'`,
    ].filter(Boolean).join(" OR ");
    const b = await sql(`DELETE FROM public.recruits WHERE ${donde} RETURNING id`);
    console.log(`limpieza: ${Array.isArray(b) ? b.length : 0} fila(s) de prueba eliminadas`);
  } catch (e) {
    console.log(`AVISO: limpieza fallo: ${e?.message ?? e}`);
  }
}

console.log(fallos === 0 ? "\nOK: E2E en vivo de la 00066 superado" : `\nERROR: ${fallos} falla(s)`);
process.exit(fallos === 0 ? 0 : 1);
