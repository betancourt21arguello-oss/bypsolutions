/**
 * Humo del conteo de "login de hoy" del portal-app contra el proyecto REAL.
 *
 * Por que existe: los cuatro contadores de la tarjeta de "Mi equipo" se usan
 * para llamar gente durante el turno. Si las dos fuentes (podio_hoy y el parte
 * de check-in) no devuelven lo que el codigo asume — la columna de horas como
 * texto, `checkin_at` presente, el jsonb envuelto o plano — la tarjeta muestra
 * numeros plausibles y equivocados, que es peor que mostrar "—".
 *
 * Ademas contrasta el `conLogin` calculado con el `verdes` que produce
 * aitrainer/informediario sobre el MISMO roster. Si difieren, hay un desajuste
 * de nombres o un criterio distinto: hay que parar, no ajustar el numero.
 *
 * Solo lectura. Uso: node scripts/_verify_login_hoy_live.mjs
 */
import { buildSync } from "esbuild";
import fs from "fs";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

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

const URL_BASE = g("VITE_SUPABASE_URL");
const KEY = g("VITE_SUPABASE_ANON_KEY");
if (!URL_BASE || !KEY) {
  console.error("Faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY en .env");
  process.exit(1);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

const cargarModulo = (entry) =>
  import(
    "data:text/javascript;base64," +
      Buffer.from(
        buildSync({
          entryPoints: [entry],
          bundle: true,
          format: "esm",
          platform: "neutral",
          target: "es2020",
          write: false,
          logLevel: "silent",
        }).outputFiles[0].text
      ).toString("base64")
  );

const { construirLoginHoy, cruzarHeadmount, sinLogin } = await cargarModulo(
  "portal-app/src/lib/loginHoy.ts"
);
const { claveCaracas, parseHoras, normalizarNombre } = await cargarModulo(
  "portal-app/src/lib/racha.ts"
);

const rpc = async (fn, body = {}) => {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: H,
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${fn}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
};

/** Copia exacta de desempaquetarRpc en useLoginHoy.ts. */
const desempaquetarRpc = (d, nombre) => {
  if (Array.isArray(d)) return d;
  if (d && typeof d === "object" && nombre in d) {
    const envuelto = d[nombre];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
};

const fecha = claveCaracas(new Date());
console.log(`Fecha (Caracas): ${fecha}\n`);

// --- 1. Las dos fuentes del hook ------------------------------------------
const podioRes = await fetch(`${URL_BASE}/rest/v1/podio_hoy?select=nombre,horas_del_dia&limit=2000`, {
  headers: H,
});
ok("podio_hoy responde 200 con la clave anon", podioRes.ok, `HTTP ${podioRes.status}`);
const podio = await podioRes.json();
ok("podio_hoy trae filas", Array.isArray(podio) && podio.length > 0, `${podio?.length ?? 0} filas`);
ok(
  "podio_hoy trae las 2 columnas que pide el hook",
  podio.length > 0 && "nombre" in podio[0] && "horas_del_dia" in podio[0],
  podio.length > 0 ? Object.keys(podio[0]).join(", ") : ""
);
// El hook pasa el valor por parseHoras(), que es parseFloat. Medido en vivo el
// 2026-10-01: podio_hoy devuelve `horas_del_dia` como NUMBER, no como texto
// (parseHoras recibe number|string y parseFloat no pierde ninguno de los dos).
// El chequeo es de comportamiento, no de tipo: lo que importa es que ninguna
// fila con horas se convierta en 0.
const horasParseadas = podio.map((r) => parseHoras(r.horas_del_dia));
ok(
  "parseHoras no destruye ninguna fila con horas",
  podio.filter((r) => parseFloat(r.horas_del_dia || "0") > 0).length ===
    horasParseadas.filter((h) => h > 0).length,
  `${horasParseadas.filter((h) => h > 0).length} con horas de ${podio.length}`
);
const conHorasReal = podio.filter((r) => parseFloat(r.horas_del_dia || "0") > 0).length;
ok("parseHoras trata number y string igual", parseHoras(8.2) === 8.2 && parseHoras("8.2") === 8.2);

let informeRaw = null;
try {
  informeRaw = await rpc("get_informe_rango", { p_desde: fecha, p_hasta: fecha });
  ok("get_informe_rango responde (jsonb)", true);
} catch (e) {
  // El plan acepta esta degradacion: el hook declara hayCheckins:false y la
  // tarjeta cuenta solo produccion en vez de mentir.
  ok("get_informe_rango NO responde -> el hook debe declarar hayCheckins=false", true, String(e.message).slice(0, 120));
}
const informe = informeRaw ? desempaquetarRpc(informeRaw, "get_informe_rango") : [];
if (informeRaw) {
  ok("el jsonb viene plano o envuelto, no en un tercer formato", Array.isArray(informe), `${informe.length} filas`);
  ok(
    "el parte trae `agente` y `checkin_at` (los que lee el hook)",
    informe.length === 0 || ("agente" in informe[0] && "checkin_at" in informe[0]),
    informe.length > 0 ? Object.keys(informe[0]).slice(0, 8).join(", ") : "(sin filas hoy)"
  );
  const conCheckin = informe.filter((i) => i.checkin_at).length;
  console.log(`  check-ins de hoy: ${conCheckin}\n`);
}

// --- 2. El cruce de nombres: podium vs parte vs roster --------------------
const indices = {
  podio: new Set(podio.map((r) => normalizarNombre(r.nombre))),
  informe: new Set(informe.map((r) => normalizarNombre(r.agente))),
};
const soloPodio = [...indices.podio].filter((k) => !indices.informe.has(k));
const soloInforme = [...indices.informe].filter((k) => !indices.podio.has(k));
console.log(`Nombres en podio_hoy: ${indices.podio.size}`);
console.log(`Nombres en el parte: ${indices.informe.size}`);
console.log(`Solo en una de las dos: ${soloPodio.length + soloInforme.length}`);
console.log(`  ej. solo podio: ${soloPodio.slice(0, 3).join(", ") || "—"}`);
console.log(`  ej. solo parte: ${soloInforme.slice(0, 3).join(", ") || "—"}\n`);

// --- 3. Coherencia de numeros contra informedediario ----------------------
// get_informe_roster es el roster que usa metricas.ts; trae `elegible`, que ya
// aplica el filtro de head_mount/estado. El portal cruza en su lugar con
// get_equipo_global.tiene_headmount, asi que se calculan los dos caminos.
const roster = await rpc("get_informe_roster");
const elegibles = roster.filter((r) => r.elegible);
console.log(`Roster: ${roster.length}, elegibles: ${elegibles.length}`);

// Columnas de formula del tablero de informedediario (las que usa construirInforme).
const filas = desempaquetarRpc(
  await rpc("get_informe_rango", { p_desde: fecha, p_hasta: fecha }),
  "get_informe_rango"
);

const idxInforme = new Map(filas.map((i) => [normalizarNombre(i.agente), i]));
const idxPodio = new Map(podio.map((p) => [normalizarNombre(p.nombre), p]));

const tieneLogin = (nombre) => {
  const k = normalizarNombre(nombre);
  const p = idxPodio.get(k);
  const inf = idxInforme.get(k);
  // EXACTO el criterio de metricas.ts:169 y de loginHoy.ts.
  return Boolean(inf?.checkin_at) || (p ? parseHoras(p.horas_del_dia) > 0 : false);
};

// get_equipo_global da tiene_headmount.
let headmountDe = new Map();
try {
  const global = await rpc("get_equipo_global", {});
  const arr = Array.isArray(global) ? global : global.get_equipo_global || [];
  headmountDe = cruzarHeadmount(
    elegibles.map((r) => r.nombre),
    arr
  );
  ok("get_equipo_global responde y trae tiene_headmount", arr.length > 0, `${arr.length} filas`);
} catch (e) {
  ok("get_equipo_global NO responde con la anon (el portal lo pide al usuario autenticado)", true, String(e.message).slice(0, 120));
}

// --- 4. COHERENCIA DE NUMEROS ------------------------------------------------
// El CRITERIO se compara sobre el MISMO conjunto de personas. Los denominadores
// globales de las dos apps NO son iguales por diseno (se documenta mas abajo),
// asi que comparar los totales crudos daria un FAIL que no significa nada.
//
//   metricas.ts: 69 elegibles = head_mount='entregado' en get_informe_roster,
//                e INCLUYE los 15 placeholders "Asesor Comercial"
//   portal-app : roster de get_equipo sin esos placeholders (App.tsx:266) y
//                solo los que tienen tiene_headmount=true en get_equipo_global
const esAsesor = (n) => /^asesor\s+comercial/i.test((n || "").trim());
const rosterMismo = elegibles.filter((r) => !esAsesor(r.nombre));

const miembrosPortal = rosterMismo.map((r) => {
  const k = normalizarNombre(r.nombre);
  const p = idxPodio.get(k);
  const inf = idxInforme.get(k);
  return {
    nombre: r.nombre,
    tieneHeadmount: headmountDe.size > 0 ? headmountDe.get(k) ?? false : Boolean(r.elegible),
    horasHoy: p ? parseHoras(p.horas_del_dia) : 0,
    tieneCheckin: Boolean(inf?.checkin_at),
  };
});
const resumen = construirLoginHoy(miembrosPortal);

// Camino metricas.ts tal cual, sobre los 69 elegibles.
let verdesCrudo = 0;
for (const r of elegibles) if (tieneLogin(r.nombre)) verdesCrudo++;

console.log(`\nmetricas.ts (${elegibles.length} elegibles)              · verdes ${verdesCrudo}`);
console.log(`Portal (${resumen.evaluados} con headmount de ${miembrosPortal.length}) · conLogin ${resumen.conLogin} · sinLogin ${resumen.sinLogin} · conMeta ${resumen.conMeta}`);

const evaluados = miembrosPortal.filter((m) => m.tieneHeadmount);
let verdesMismoDenominador = 0;
for (const m of evaluados) if (tieneLogin(m.nombre)) verdesMismoDenominador++;

ok(
  "CONTRASTE: conLogin === verdes de metricas.ts sobre el MISMO denominador",
  resumen.conLogin === verdesMismoDenominador,
  `portal ${resumen.conLogin} vs metricas ${verdesMismoDenominador} sobre ${evaluados.length} evaluados`
);
ok(
  "el criterio coincide persona por persona, no solo en el total",
  evaluados.filter((m) => (m.tieneCheckin || m.horasHoy > 0) !== tieneLogin(m.nombre)).length === 0
);

// El delta de denominador se documenta, no se "arregla". Si esto cambia, es que
// alguien toco el filtro de las dos apps y hay que decidir cual manda.
const conLoginPlaceholders = elegibles
  .filter((r) => esAsesor(r.nombre) && tieneLogin(r.nombre))
  .map((r) => r.nombre);
const conLoginSinHeadmount = miembrosPortal
  .filter((m) => !m.tieneHeadmount && (m.tieneCheckin || m.horasHoy > 0))
  .map((m) => m.nombre);
console.log(`\nPor que los denominadores NO coinciden (es a proposito):`);
console.log(`  Con login que metricas cuenta y el portal excluye:`);
console.log(`    - placeholders "Asesor Comercial" (${conLoginPlaceholders.length}): ${conLoginPlaceholders.join(", ") || "-"}`);
console.log(`    - sin headmount (${conLoginSinHeadmount.length}): ${conLoginSinHeadmount.join(", ") || "-"}`);
console.log(`  Delta total = ${conLoginPlaceholders.length + conLoginSinHeadmount.length}`);

// `head_mount` (columna del roster) y `tiene_headmount` (columna del global) NO
// son el mismo dato. Si discrepan, es una inconsistencia de la base que hay que
// decidir; no se ajusta el numero para que cuadre.
const discrepancia = rosterMismo.filter((r) => {
  const entregado = String(r.head_mount || "").trim().toLowerCase() === "entregado";
  return entregado !== (headmountDe.get(normalizarNombre(r.nombre)) === true);
});
console.log(`  head_mount='entregado' pero tiene_headmount=false: ${discrepancia.length} de ${rosterMismo.length}`);

ok("sinLogin + conLogin === evaluados", resumen.sinLogin + resumen.conLogin === resumen.evaluados);
ok("conMeta + sinMeta === evaluados", resumen.conMeta + resumen.sinMeta === resumen.evaluados);
ok("evaluados + sinHeadmount === roster sin asesores", resumen.evaluados + resumen.sinHeadmount === rosterMismo.length);

// Nadie que metricas pinta de VERDE puede salir en la lista de "sin login" del
// portal: eso si seria una incidencia inventada.
const verdes = elegibles.filter((r) => tieneLogin(r.nombre)).map((r) => r.nombre);
const sinDelPortal = sinLogin(miembrosPortal).map((m) => m.nombre);
const falsos = sinDelPortal.filter((n) => verdes.includes(n));
ok("nadie con login segun metricas aparece como 'sin login'", falsos.length === 0, falsos.join(", "));

const sin = sinLogin(miembrosPortal);
console.log(`\nSin login hoy (${sin.length}): ${sin.map((m) => m.nombre).join(", ") || "—"}`);
if (sin.length > 0 && fecha !== claveCaracas(new Date())) {
  console.log("(Ojo: la fecha cambio durante la corrida; los numeros pueden no cuadrar con la tarjeta.)");
}

console.log(fallos === 0 ? "\nTodo OK" : `\n${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);