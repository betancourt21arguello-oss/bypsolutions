/**
 * Rellena daily_podio desde la RPC de EmpowerLink, que es la VERDAD.
 *
 * POR QUE ESTO EXISTE (investigado 2026-09-26):
 *   El scraper legacy (daily_podio.js) leia el tooltip del sparkline del DOM,
 *   que la app dibuja con 14 dias FIJOS. Por eso daily_podio arrancaba el
 *   13/09 y nunca iba a mas de 14 dias: el 1 al 12 de septiembre no existia
 *   en nuestra base, y en octubre pasaria lo mismo.
 *
 *   La RPC partner_ranking_de_mi_gente(p_desde, p_hasta) si cubre el rango
 *   pedido, y trae por persona:
 *     horas, horas_aprobadas, serie_horas[14], serie_aprobadas[14]
 *   La serie son SIEMPRE los 14 dias que TERMINAN en p_hasta, asi que para
 *   cubrir un mes completo se piden varios tramos y se cosen por fecha.
 *
 * SEGURIDAD:
 *   - Escribe solo filas cuya fecha caiga DENTRO del mes pedido.
 *   - Nunca escribe fechas futuras: la RPC devuelve ceros para dias que
 *     todavia no ocurrieron, y sellarlos con fuente_verif convertiria
 *     "no ha pasado" en "se verifico que no produjo", que no es lo mismo.
 *   - No pisa filas ya verificadas, salvo --forzar. Excepcion: HOY siempre se
 *     reescribe, porque la jornada sigue abierta y el valor de la manana queda
 *     viejo al mediodia.
 *   - Idempotente: se puede volver a correr sin efectos raros.
 *
 * Uso:
 *   node scripts/_backfill_desde_rpc.mjs --mes 2026-09 [--leer dump.json] [--simular] [--forzar] [--top 10]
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

const NUESTRA = g("VITE_SUPABASE_URL");
const SERVICE = g("SUPABASE_SERVICE_ROLE_KEY");

// --- argumentos --------------------------------------------------------------
// El token de sesion de la plataforma es un JWT con firma ES256. Copiado a
// mano llega con la firma corrupta y PostgREST lo rechaza con
// "None of the keys was able to decode the JWT" (PGRST301), aunque no este
// vencido. Por eso la fuente de datos es el volcado que arma
// _backfill_console.mjs.txt desde la consola del navegador, donde la sesion SI
// valida. La escritura siempre va por la service_role de NUESTRO proyecto.
const args = process.argv.slice(2);
const argDe = (n, d) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : d;
};
const MES = argDe("--mes", "2026-09");
const FORZAR = args.includes("--forzar");
const SIMULAR = args.includes("--simular");
const DUMP = argDe("--leer", "backfill_dump.json");
const TOP = Number(argDe("--top", "12")) || 12;

const [anio, mesNum] = MES.split("-").map(Number);
const ULT = new Date(Date.UTC(anio, mesNum, 0)).getUTCDate(); // 30 / 31 / 28
const add2 = (n) => String(n).padStart(2, "0");
const key = (d) => `${anio}-${add2(mesNum)}-${add2(d)}`;
const INICIO = key(1);
const FIN = key(ULT);

/** 'YYYY-MM-DD' de HOY en zona Caracas: el corte contra fechas futuras. */
const HOY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Caracas",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

/**
 * Redondeo a 2 decimales. La columna es numeric(6,2) y el scraper legacy
 * guardaba UN decimal (3.3 donde la RPC dice 3.26), asi que comparar con mas
 * precision que eso da por detected "cambios" que no lo son.
 */
const r2 = (n) => Math.round(n * 100) / 100;
const mismo = (a, b) => Math.abs(r2(a) - r2(b)) < 0.005;

if (!NUESTRA || !SERVICE) {
  console.error("Faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env");
  process.exit(1);
}
console.log(`Mes ${MES} (${ULT} dias) | hoy Caracas: ${HOY}`);

// --- celdas desde el volcado -------------------------------------------------
if (!fs.existsSync(DUMP)) {
  console.error(
    `No existe ${DUMP}.\n` +
      " textarea #backfill_dump como backfill_dump.json (recomendado)."
  );
  process.exit(1);
}

const volcado = JSON.parse(fs.readFileSync(DUMP, "utf8"));
const celdas = new Map();
for (const f of volcado.filas || []) {
  celdas.set(`${f.fecha}|${f.nombre}`, {
    horas: Math.max(0, Number(f.horas) || 0),
    // `aprobadas` puede LEGER por encima de la produccion del mismo dia: el QC
    // aprueba con rezago (el 26 aprueba lo del 25). Por eso NO se recorta aca;
    // la coherencia se valida como agregado por persona, mas abajo.
    aprobadas: Math.max(0, Number(f.aprobadas) || 0),
  });
}

const todasFechas = [...new Set([...celdas.keys()].map((k) => k.split("|")[0]))].sort();
const personas = new Set([...celdas.keys()].map((k) => k.split("|")[1]));
console.log(`Origen: ${DUMP}`);
console.log(`Celdas: ${celdas.size} | personas: ${personas.size} | dias: ${todasFechas.length}`);

// --- validacion antes de tocar nada -------------------------------------------
const problemas = [];

// 1) Fechas futuras o fuera del mes: la RPC devuelve ceros para lo que no ha
//    ocurrido, y escribirlos marcaria el mes como verificado mas alla de lo que
//    la plataforma sabe.
const aDescartar = new Set(todasFechas.filter((f) => f > HOY || f < INICIO || f > FIN));
if (aDescartar.size) {
  for (const k of [...celdas.keys()]) if (aDescartar.has(k.split("|")[0])) celdas.delete(k);
  // Un solo aviso: decir "faltan estos dias" despues de acabarlos de quitar
  // hace pensar que la costura de la RPC se rompio, y no es el caso.
  problemas.push(
    `Descartadas ${aDescartar.size} fecha(s) que todavia no ocurren (hoy es ${HOY}): ` +
      `${[...aDescartar].sort().join(", ")}. El mes queda con datos hasta el ${HOY}, ` +
      `que es lo maximo verificable.`
  );
}

// 2) Cobertura: si faltan dias SINCRONICOS entre el 1 y hoy, la costura de
//    tramos de la RPC se rompio y escribir parcial deja huecos que despues nadie
//    va a notar. Los dias posteriores a hoy no se exigen: todavia no pasaron.
const ultimoUtil = HOY >= INICIO && HOY <= FIN ? HOY : INICIO;
const fechas = [...new Set([...celdas.keys()].map((k) => k.split("|")[0]))].sort();
const faltantes = [];
for (let d = 1; d <= ULT; d++) {
  const f = key(d);
  if (f > ultimoUtil) break;
  if (!fechas.includes(f)) faltantes.push(f);
}
if (faltantes.length) {
  problemas.push(
    `Faltan ${faltantes.length} dia(s) entre el 1 y el ${ultimoUtil}: ` +
      `${faltantes.join(", ")}. La costura de tramos de la RPC esta incompleta.`
  );
}

// 3) Coherencia aprobada/producida. OJO con el nivel del chequeo: por DIA puede
//    haber aprobadas > produccion legitimamente, asi que la comparacion valida
//    es la SUMA del mes por persona.
const porPersona = new Map();
for (const [k, v] of celdas) {
  const nombre = k.split("|")[1];
  const e = porPersona.get(nombre) || { h: 0, a: 0 };
  e.h += v.horas;
  e.a += v.aprobadas;
  porPersona.set(nombre, e);
}
const incoherentes = [...porPersona.entries()]
  .filter(([, e]) => e.a > e.h + 0.05)
  .sort((x, y) => y[1].a - y[1].h - (x[1].a - x[1].h));
if (incoherentes.length) {
  const muestra = incoherentes
    .slice(0, 5)
    .map(([n, e]) => `${n} (${r2(e.h)} prod / ${r2(e.a)} apr)`)
    .join("; ");
  problemas.push(
    `${incoherentes.length} persona(s) con aprobadas > producidas en el mes: ${muestra}` +
      (incoherentes.length > 5 ? " ..." : "")
  );
}

// --- estado actual en produccion (para el diff) ------------------------------
// Paginado a proposito: PostgREST corta las respuestas en 1000 filas y con 142
// personas x 30 dias son ~4200. Sin paginar, el diff se calcularia contra un
// subconjunto y pareceria que "no hay nada que cambiar" donde en realidad no se
// vio nada. El filtro por mes va en la URL para no traer otros meses.
const h = {
  apikey: SERVICE,
  Authorization: `Bearer ${SERVICE}`,
  "Content-Type": "application/json",
};
const urlActual =
  `${NUESTRA}/rest/v1/daily_podio?select=fecha,nombre,horas_del_dia,horas_aprobadas_dia,fuente_verif` +
  `&fecha=gte.${INICIO}&fecha=lte.${FIN}&order=fecha.asc`;

const actuales = [];
const PAGINA = 1000;
for (let off = 0; ; off += PAGINA) {
  const r = await fetch(`${urlActual}&limit=${PAGINA}&offset=${off}`, { headers: h });
  if (!r.ok) {
    throw new Error(`No se pudo leer daily_podio: ${r.status} ${(await r.text()).slice(0, 200)}`);
  }
  const pagina = await r.json();
  actuales.push(...pagina);
  if (pagina.length < PAGINA) break;
}
const porClave = new Map(actuales.map((f) => [`${String(f.fecha).slice(0, 10)}|${f.nombre}`, f]));
console.log(`\nFilas del mes ya en produccion: ${actuales.length} (leidas paginadas)`);

// --- diff: que cambia realmente ----------------------------------------------
const ahora = new Date().toISOString();
const filas = [];
let nuevas = 0;
let actualizadas = 0;
let iguales = 0;
let omitidas = 0;
const cambios = [];

for (const [k, v] of celdas) {
  const [fecha, nombre] = k.split("|");
  const prev = porClave.get(k);
  // HOY se reescribe siempre: es la fila provisional y su valor envejece
  // durante el dia. El resto se respeta salvo --forzar.
  if (prev?.fuente_verif && !FORZAR && fecha !== HOY) {
    omitidas++;
    continue;
  }
  const antes = Number(prev?.horas_del_dia ?? 0);
  const antesApr = Number(prev?.horas_aprobadas_dia ?? 0);
  if (!prev) {
    nuevas++;
  } else if (!mismo(antes, v.horas) || !mismo(antesApr, v.aprobadas)) {
    actualizadas++;
    cambios.push({ fecha, nombre, antes, ahora: v.horas, antesApr, ahoraApr: v.aprobadas });
  } else {
    iguales++;
  }
  filas.push({
    fecha,
    nombre,
    horas_del_dia: v.horas,
    horas_aprobadas_dia: v.aprobadas,
    fuente_verif: ahora,
    es_provisional: fecha === HOY,
  });
}

console.log(`\n=== DIFF ===`);
console.log(
  `nuevas: ${nuevas} | actualizadas: ${actualizadas} | sin cambio: ${iguales}` +
    ` | omitidas (ya verificadas): ${omitidas}`
);

// Totales por dia: la foto que hay que leer antes de escribir.
const porDia = new Map();
for (const [k, v] of celdas) {
  const fecha = k.split("|")[0];
  const prev = porClave.get(k);
  const e = porDia.get(fecha) || { prodAntes: 0, prodAhora: 0, aprAntes: 0, aprAhora: 0, activos: 0 };
  e.prodAntes += Number(prev?.horas_del_dia ?? 0);
  e.prodAhora += v.horas;
  e.aprAntes += Number(prev?.horas_aprobadas_dia ?? 0);
  e.aprAhora += v.aprobadas;
  if (v.horas > 0) e.activos++;
  porDia.set(fecha, e);
}
console.log("\nfecha          prod: antes  ->  ahora  (dif)        apr: antes  ->  ahora  (dif)     activos");
for (const f of [...porDia.keys()].sort()) {
  const e = porDia.get(f);
  const dp = e.prodAhora - e.prodAntes;
  const da = e.aprAhora - e.aprAntes;
  const mp = Math.abs(dp) > 0.05 ? "*" : " ";
  const ma = Math.abs(da) > 0.05 ? "*" : " ";
  console.log(
    `${f} ${e.prodAntes.toFixed(2).padStart(11)} -> ${e.prodAhora.toFixed(2).padStart(8)}${mp}` +
      ` ${dp.toFixed(2).padStart(7)}  ${e.aprAntes.toFixed(2).padStart(11)} -> ${e.aprAhora.toFixed(2).padStart(8)}${ma}` +
      ` ${da.toFixed(2).padStart(7)}  ${String(e.activos).padStart(6)}`
  );
}

// Los cambios nominalmente mas grandes: son los que hay que revisar a ojo.
cambios.sort((a, b) => Math.abs(b.ahora - b.antes) - Math.abs(a.ahora - a.antes));
if (cambios.length) {
  console.log(`\n=== ${Math.min(TOP, cambios.length)} cambios mas grandes ===`);
  console.log("fecha         nombre                                 prod antes->ahora   apr antes->ahora");
  for (const c of cambios.slice(0, TOP)) {
    const n = c.nombre.length > 38 ? c.nombre.slice(0, 37) + "..." : c.nombre.padEnd(38);
    console.log(
      `${c.fecha} ${n} ${c.antes.toFixed(2).padStart(6)}->${c.ahora.toFixed(2).padEnd(8)}` +
        ` ${c.antesApr.toFixed(2).padStart(6)}->${c.ahoraApr.toFixed(2)}`
    );
  }
  if (cambios.length > TOP) console.log(`  ... y ${cambios.length - TOP} mas.`);
}

if (problemas.length) {
  console.log(`\n=== VALIDACION (${problemas.length}) ===`);
  for (const p of problemas) console.log("  ! " + p);
}

if (SIMULAR) {
  console.log(`\nSIMULAR: no se escribe nada (${filas.length} filas habrian cambiado).`);
  process.exit(0);
}

// --- escritura por lotes -----------------------------------------------------
const LOTE = 200;
let escritas = 0;
for (let i = 0; i < filas.length; i += LOTE) {
  const lote = filas.slice(i, i + LOTE);
  const r = await fetch(`${NUESTRA}/rest/v1/daily_podio?on_conflict=fecha,nombre`, {
    method: "POST",
    headers: { ...h, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(lote),
  });
  if (!r.ok) throw new Error(`Escritura fallo: ${r.status} ${(await r.text()).slice(0, 300)}`);
  escritas += lote.length;
  process.stdout.write(`\r  escrito ${escritas}/${filas.length}`);
}
console.log(
  `\nOK: ${escritas} filas escritas en daily_podio (mes ${MES}, ` +
    `${FORZAR ? "forzado" : "solo no verificadas + hoy"}).`
);

// --- recalcular metricas del mes ---------------------------------------------
// Sin esto, mediana / total_equipo / rank del dia quedan con los valores del
// scraper viejo y el tablero muestra numeros que ya no corresponden a las filas.
const fechasTocadas = [...new Set(filas.map((f) => f.fecha))].sort();
const rRec = await fetch(`${NUESTRA}/rest/v1/rpc/podio_recalcular`, {
  method: "POST",
  headers: h,
  body: JSON.stringify({ p_fechas: fechasTocadas }),
});
if (!rRec.ok) {
  console.warn(`! podio_recalcular fallo: ${(await rRec.text()).slice(0, 200)}`);
  process.exitCode = 1;
} else {
  const j = await rRec.json();
  const tot = j.reduce((a, b) => a + b.filas_procesadas, 0);
  console.log(`OK: podio_recalcular: ${j.length} dia(s), ${tot} fila(s) recalculada(s).`);
}

// --- verificacion de cierre --------------------------------------------------
// get_podio_mes es la misma vista que lee el frontend: si aca ya cuadra, la
// pagina va a mostrar lo mismo.
const rRango = await fetch(`${NUESTRA}/rest/v1/rpc/get_podio_mes`, {
  method: "POST",
  headers: h,
  body: JSON.stringify({ p_mes: INICIO }),
});
if (rRango.ok) {
  const meses = await rRango.json();
  console.log(
    `OK: get_podio_mes: ${meses.length} agente(s) con fila, ` +
      `${meses.filter((m) => m.horas_mes > 0).length} con horas, ` +
      `${meses.filter((m) => m.verificado).length} verificados.`
  );
} else {
  console.warn(`! get_podio_mes no respondio: ${(await rRango.text()).slice(0, 200)}`);
}
