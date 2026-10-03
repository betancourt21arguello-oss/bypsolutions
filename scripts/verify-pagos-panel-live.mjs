/**
 * Verificacion en vivo del link que genera el chip "faltan datos de pago"
 * (Panel > Mi equipo de portal-app).
 *
 * Lo que comprueba y por que no lo cubre el test unitario:
 *
 *   El test (`npm run test:portal:pagos`) demuestra que la FUNCION arma la URL
 *   correcta. Esto demuestra que esa URL LLEGA al formulario y no a la landing.
 *   El motivo es el 308 de Cloudflare: `/addpaymentmethod` (sin barra) se
 *   redirige a `/addpaymentmethod/`, y sin barra el navegador lo sigue, pero hay
 *   clientes de WhatsApp y de API que no lo hacen y el candidato ve la landing
 *   en vez del formulario. Como el chip lo van a clickear supervisores desde un
 *   navegador, el caso de WhatsApp no aplica aca, pero la barra final se
 *   mantiene igual para que las dos copias del link (este panel y
 *   recruitment-admin) no puedan divergir.
 *
 * Ademas comprueba que el token que se manda es REAL: si el panel fabricara un
 * link con un token inventado, el formulario responderia 403 y el supervisor se
 * quedaria sin poder hacer nada. Un link con token real responde 200.
 *
 *   node scripts/verify-pagos-panel-live.mjs
 */
import fs from "fs";
import { buildSync } from "esbuild";

const env = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const read = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${k}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const SUPABASE_URL = read("VITE_SUPABASE_URL");
const SERVICE_KEY = read("SUPABASE_SERVICE_ROLE_KEY");

let failed = false;
const check = (ok, label, detail = "") => {
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${label}${detail ? " -> " + detail : ""}`);
  if (!ok) failed = true;
};

// Se importa la MISMA funcion que usa el panel, no una copia: si alguien cambia
// paymentLinkFor, este script cambia con ella.
const salida = buildSync({
  entryPoints: ["portal-app/src/lib/pagos.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;
const { paymentLinkFor } = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

// El panel corre como `authenticated`; aca se usa service_role solo para leer.
// `anon` NO puede leer esta tabla (migracion 00049 le revoca el permiso a
// proposito, para que el candado del token sirva de algo).
const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/list_payment_methods`, {
  method: "POST",
  headers: {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ p_only_pending: false }),
});
if (!res.ok) {
  console.log(`[FALLO] no se pudo leer list_payment_methods: HTTP ${res.status}`);
  process.exit(1);
}
const filas = await res.json();

console.log(`Filas leidas: ${filas.length}\n`);

// --- 1. Mismas columnas que espera el TS ------------------------------------
const NECESARIAS = ["recruit_id", "full_name", "binance_id", "status", "locked", "payment_token"];
const ausentes = NECESARIAS.filter((c) => !(c in filas[0]));
check(
  ausentes.length === 0,
  "list_payment_methods devuelve las columnas que usa PaymentMethodFila",
  ausentes.length ? "faltan: " + ausentes.join(", ") : `${NECESARIAS.length}/${NECESARIAS.length}`
);

// --- 2. El link armandose resuelve al formulario, no a la landing -----------
// Se eligen filas REALES en el estado que el chip marca como "falta".
const faltan = filas.filter((f) => !(f.locked && f.binance_id));
console.log(`\nFilas que el chip marcaria como "falta": ${faltan.length}`);

let landings = 0;
let probados = 0;
for (const fila of faltan.slice(0, 5)) {
  const url = paymentLinkFor(fila.recruit_id, fila.payment_token);
  const r = await fetch(url, { redirect: "follow" });
  probados++;
  // El id del formulario vive en la URL; la landing de /apply/ no lo lleva.
  const llegoAlFormulario = r.url.includes("/addpaymentmethod/");
  if (!llegoAlFormulario) landings++;
  check(
    r.status === 200 && llegoAlFormulario,
    `link de "${(fila.full_name || "").trim()}" abre el formulario`,
    `HTTP ${r.status} -> ${r.url.split("?")[0]}`
  );
}

// --- 3. El token del link es VALIDO para el backend ------------------------
// El formulario es un shell de SPA: responde 200 siempre, as que el status HTTP
// NO puede distinguir un token bueno de uno falso (por eso el control de arriba
// no mira el 200). Quien valida es `get_payment_method`, el RPC que corre la
// pagina al abrir el link. Se llama con el par REAL y con uno inventado: el
// primero tiene que devolver la fila y el segundo, `invalid_link`. Asi se
// demuestra que el link que arma el panel abre el formulario con el dato
// correcto y no una pantalla de error.
const ANON = read("VITE_SUPABASE_ANON_KEY");
const rpc = (name, body) =>
  fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const muestra = faltan[0];
const rBueno = await rpc("get_payment_method", {
  p_recruit_id: muestra.recruit_id,
  p_token: muestra.payment_token,
});
const bueno = await rBueno.json().catch(() => null);
check(
  rBueno.ok && bueno && bueno.ok === true,
  "el token real del link abre el formulario con el dato correcto",
  `recruit "${(muestra.full_name || "").trim()}" -> ${JSON.stringify(bueno).slice(0, 90)}`
);

const rFalso = await rpc("get_payment_method", {
  p_recruit_id: muestra.recruit_id,
  p_token: "0".repeat(64),
});
const falso = await rFalso.json().catch(() => null);
check(
  !falso || falso.ok === false || falso.reason === "invalid_link",
  "un token inventado NO abre el formulario (control negativo real)",
  JSON.stringify(falso).slice(0, 90)
);

// --- 4. El token viaja en la query, no en el cuerpo -------------------------
const conToken = paymentLinkFor(
  filas[0].recruit_id,
  filas[0].payment_token
);
check(
  conToken.includes(`t=${filas[0].payment_token}`) && !conToken.includes("#"),
  "el token viaja como query param (el formulario corre como anon y lo lee de la URL)"
);

console.log("");
console.log(
  failed
    ? "FALLO la verificacion en vivo"
    : `OK  ${probados} links reales resuelven al formulario, ninguno cae en la landing (${landings} landings)`
);
process.exit(failed ? 1 : 0);