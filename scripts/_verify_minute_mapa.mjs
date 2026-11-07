/**
 * Verificacion del MAPEO DE MINUTE del informe (aitrainer/informediario).
 *
 * Que existe: la actividad de Minute es la unica fuente del informe que se
 * cruza con el roster POR NUMERO DE PUESTO y no por nombre, porque el mismo
 * puesto se escribe distinto en cada lado:
 *
 *     roster   "Asesor Comercial 001"   |  "Asesor Comercial 14"
 *     Minute   "Asesor Comercial"       |  "Asesor Comercial 14"
 *
 * Por que merece banco propio: si el cruce se rompe NO falla nada. El portal
 * sigue andando y lo que hace es mostrar los minutos de UNA POSICION en la
 * tarjeta de OTRA persona — o sea, atribuirle produccion a quien no la tuvo.
 * Es un error silencioso, plausible, y con nombres de por medio.
 *
 * La regla vive en dos sitios por necesidad (la migracion .062 la calcula en
 * SQL y lib/minute.ts la replica para poder verificarla sin base de datos), y
 * el modulo existe en dos copias (informediario y portal-app, que comparten
 * codigo solo por copia). Los dos pares se verifican aqui.
 *
 * Uso: node scripts/_verify_minute_mapa.mjs
 */
import { buildSync } from "esbuild";
import { readFileSync } from "node:fs";

async function cargar(ruta) {
  const salida = buildSync({
    entryPoints: [ruta],
    bundle: true,
    format: "esm",
    platform: "neutral",
    target: "es2020",
    write: false,
    logLevel: "silent",
  }).outputFiles[0].text;
  return import("data:text/javascript;base64," + Buffer.from(salida).toString("base64"));
}

const informe = await cargar("aitrainer/informediario/src/lib/minute.ts");
const portal = await cargar("portal-app/src/lib/minute.ts");

const RUTA_SQL = "supabase/migrations/20240101000062_informe_diario_minute.sql";
const sql = readFileSync(RUTA_SQL, "utf8");

let ok = 0;
let fallos = 0;
function check(nombre, cond, detalle = "") {
  if (cond) {
    ok++;
    console.log(`PASS  ${nombre}`);
  } else {
    fallos++;
    console.log(`FAIL  ${nombre} :: ${detalle}`);
  }
}

// ---------------------------------------------------------------------------
// 0. LA REGLA DEL SQL, EXTRAIDA DEL PROPIO SQL
//
// No se copia a mano: se lee el regexp del archivo de la migracion. Si alguien
// cambia la regla en SQL y no en el cliente (o al reves), esto lo canta. Es la
// unica forma de verificar un par SQL/JS sin base de datos.
// ---------------------------------------------------------------------------
const mRegex = sql.match(/regexp_match\(btrim\(MAX\(user_label\)\),\s*'([^']+)'\)/);
check("S0 la migracion calcula `posicion` con un regexp reconocible", Boolean(mRegex), RUTA_SQL);

const patronSql = mRegex ? mRegex[1] : null;
// En SQL el patron es '([0-9]+)\s*$'. En JS `\s` y `$` valen igual y el grupo 1
// es el numero, asi que la traduccion es directa y sin retocar el patron.
const regexSql = patronSql ? new RegExp(patronSql) : null;


// ---------------------------------------------------------------------------
// 1. LA BATERIA: las formas en que el roster y Minute escriben el mismo puesto
// ---------------------------------------------------------------------------
const MARCADORES = [
  "Asesor Comercial", // el 001, sin numeros
  "Asesor Comercial 1",
  "Asesor Comercial 001",
  "Asesor Comercial 01",
  "Asesor Comercial 2",
  "Asesor Comercial 002",
  "Asesor Comercial 13",
  "Asesor Comercial 14",
  "Asesor Comercial 014",
  "Asesor Comercial 15",
  "Asesor Comercial 16",
  "Asesor Comercial 016",
  "Asesor Comercial 17",
  "Asesor Comercial 017",
];

// Nombres reales que NO son marcadores. El segundo es el peligroso: lleva la
// palabra "Comercial" pegada al nombre, y con un `includes()` cualquiera
// acabaria cobrando los minutos del puesto 1.
const NOMBRES_REALES = [
  "Ana Trabajo",
  "Alejandro Davila Comercial",
  "Comercialización Norte",
  "Comercial",
  "Maria Asesora",
  "Asesor de Ventas",
  "Pedro 123",
  "",
  "   ",
];

// ---------------------------------------------------------------------------
// 2. El lado ROSTER: totalidad, base = 1, y cada posicion con SU numero
// ---------------------------------------------------------------------------
const porNombre = new Map();
for (const n of MARCADORES) porNombre.set(n, informe.posicionDeNombre(n));

check(
  "R1 el rótulo base 'Asesor Comercial' es la posición 1",
  porNombre.get("Asesor Comercial") === 1,
  String(porNombre.get("Asesor Comercial"))
);
check(
  "R2 'Asesor Comercial 001' y 'Asesor Comercial' son LA MISMA posición",
  porNombre.get("Asesor Comercial 001") === porNombre.get("Asesor Comercial"),
  `${porNombre.get("Asesor Comercial 001")} vs ${porNombre.get("Asesor Comercial")}`
);
check(
  "R3 los ceros a la izquierda no crean otra posición ('014' === '14')",
  porNombre.get("Asesor Comercial 014") === porNombre.get("Asesor Comercial 14"),
  `${porNombre.get("Asesor Comercial 014")} vs ${porNombre.get("Asesor Comercial 14")}`
);

// Todas las formas de escribir la posicion N dan N, para N = 1..17.
const malas = [];
for (let n = 1; n <= 17; n++) {
  for (const f of [`Asesor Comercial ${n}`, `Asesor Comercial ${String(n).padStart(3, "0")}`]) {
    if (informe.posicionDeNombre(f) !== n) malas.push(`${f} -> ${informe.posicionDeNombre(f)}`);
  }
}
check(
  "R4 las posiciones 1..17 se resuelven en sus dos formas (suelta y con padding)",
  malas.length === 0,
  malas.join(", ")
);

// Las 17 posiciones dan 17 numeros DISTINTOS: si dos formas cayeran en el mismo
// numero, dos personas compartirian tarjeta y minutos.
const numeros = new Set();
for (let n = 1; n <= 17; n++) numeros.add(informe.posicionDeNombre(`Asesor Comercial ${n}`));
check("R5 las 17 posiciones dan 17 números distintos", numeros.size === 17, `size=${numeros.size}`);
check(
  "R6 la posición 17 existe y no se desborda a 1",
  informe.posicionDeNombre("Asesor Comercial 017") === 17,
  String(informe.posicionDeNombre("Asesor Comercial 017"))
);

// ---------------------------------------------------------------------------
// 3. El lado que MAS importa: los nombres reales NO entran al cruce
//
// posicionDeNombre devuelve null (no un numero) para todo lo que no sea un
// marcador, y devuelve null y NO 1 a proposito: un 1 silencioso le daria a un
// agente real los minutos del puesto 1.
// ---------------------------------------------------------------------------
const colados = NOMBRES_REALES.filter((n) => informe.posicionDeNombre(n) !== null);
check(
  "X1 ningún nombre real se resuelve a una posición",
  colados.length === 0,
  colados.map((n) => `"${n}" -> ${informe.posicionDeNombre(n)}`).join(", ")
);
check(
  "X2 'Alejandro Davila Comercial' NO cobra los minutos del puesto 1",
  informe.posicionDeNombre("Alejandro Davila Comercial") === null
);
check(
  "X3 'Comercialización Norte' NO se confunde con 'Comercial'",
  informe.posicionDeNombre("Comercialización Norte") === null
);

// ---------------------------------------------------------------------------
// 4. La regla del CLIENTE y la del SQL, sobre las etiquetas de Minute
// ---------------------------------------------------------------------------
const ETIQUETAS_MINUTE = [
  "Asesor Comercial",
  "Asesor Comercial 1",
  "Asesor Comercial 2",
  "Asesor Comercial 13",
  "Asesor Comercial 14",
  "Asesor Comercial 016",
  "Asesor Comercial 17",
  "Asesor Comercial 017",
  "Asesor Comercial  9", // espacios de mas antes del numero
  " ASESOR COMERCIAL 12 ", // mayusculas y espacios alrededor
  "Asesor Comercial 100",
  "Carmen Minute", // cuenta sin numero: el SQL la manda al 1
  "Equipo",
];

const desacuerdos = [];
for (const e of ETIQUETAS_MINUTE) {
  const js = informe.posicionDeLabel(e);
  const sq = posicionSql(e);
  if (js !== sq) desacuerdos.push(`"${e}": cliente=${js} sql=${sq}`);
}
check(
  "S1 posicionDeLabel() coincide con el regexp de la migración en toda la batería",
  desacuerdos.length === 0,
  desacuerdos.join(", ")
);
check(
  "S2 una etiqueta de Minute sin número cae en la posición 1 (igual que el SQL)",
  informe.posicionDeLabel("Carmen Minute") === 1,
  String(informe.posicionDeLabel("Carmen Minute"))
);
check(
  "S3 el padding de Minute también colapsa ('016' === '16')",
  informe.posicionDeLabel("Asesor Comercial 016") === informe.posicionDeLabel("Asesor Comercial 16"),
  `${informe.posicionDeLabel("Asesor Comercial 016")} vs ${informe.posicionDeLabel("Asesor Comercial 16")}`
);

// ---------------------------------------------------------------------------
// 5. LAS DOS COPIAS SE COMPORTAN IGUAL
//
// Se comparan por COMPORTAMIENTO y no por bytes: las dos copias usan comillas
// distintas (' vs ") y un diff textual daria ruido. Lo que importa es que no
// puedan divergir en el resultado.
// ---------------------------------------------------------------------------
const FUNCS = ["posicionDeNombre", "posicionDeLabel", "horasDeMinutos", "formatoHoras", "lineaMinute", "mapPorPosicion"];
for (const f of FUNCS) {
  check(`C0 ${f}() existe en las dos copias`, typeof informe[f] === "function" && typeof portal[f] === "function");
}

const ENTRADAS = [...MARCADORES, ...NOMBRES_REALES, ...ETIQUETAS_MINUTE];
const divergencias = [];
for (const e of ENTRADAS) {
  if (informe.posicionDeNombre(e) !== portal.posicionDeNombre(e)) divergencias.push(`posicionDeNombre("${e}")`);
  if (informe.posicionDeLabel(e) !== portal.posicionDeLabel(e)) divergencias.push(`posicionDeLabel("${e}")`);
}
check(
  "C1 posicionDeNombre/posicionDeLabel dan lo mismo en informediario y portal-app",
  divergencias.length === 0,
  divergencias.slice(0, 5).join(", ")
);

// lineaMinute: los tres estados y los casos que separan "no produjo" de "no lo
// sabemos", que es la distincion del modulo.
const CASOS_LINEA = [
  undefined,
  null,
  { minutos: 0, videos: 0, flagged: 0, bonus: 0 }, // fila con cero: HAY dato
  { minutos: 225, videos: 2, flagged: 0, bonus: 0 }, // 3,8 h
  { minutos: 60, videos: 1, flagged: 0, bonus: 0 }, // singular
  { minutos: 90, videos: 3, flagged: 2, bonus: 1 }, // con marcados y bonus
];
const lineas = CASOS_LINEA.map((c) => informe.lineaMinute(c));
const lineasPortal = CASOS_LINEA.map((c) => portal.lineaMinute(c));
check(
  "C2 lineaMinute da lo mismo en las dos copias",
  JSON.stringify(lineas) === JSON.stringify(lineasPortal),
  JSON.stringify(lineas) + " vs " + JSON.stringify(lineasPortal)
);
check("L1 sin fila dice 'Sin dato de Minute' (no un cero)", lineas[0] === "Sin dato de Minute", lineas[0]);
check("L2 null dice lo mismo que undefined", lineas[0] === lineas[1], `${lineas[0]} vs ${lineas[1]}`);
check(
  "L3 una fila con cero NO dice 'no trabajó': dice 'Sin producción registrada'",
  lineas[2] === "Sin producción registrada",
  lineas[2]
);
check("L4 'no produjo' y 'no lo sabemos' son cadenas DISTINTAS", lineas[2] !== lineas[0], `${lineas[2]} vs ${lineas[0]}`);
check("L5 225 min se leen '3,8 h' y NO '0,5 h'", lineas[3].startsWith("3,8 h"), lineas[3]);
check("L6 singular en 1 video", lineas[4].includes("1 video") && !lineas[4].includes("1 videos"), lineas[4]);
check("L7 plural en 3 videos", lineas[5].includes("3 videos"), lineas[5]);
check(
  "L8 los marcados y los bonus salen solo cuando existen",
  lineas[5].includes("2 marcados") && lineas[5].includes("1 bonus") && !lineas[3].includes("bonus"),
  `${lineas[5]} / ${lineas[3]}`
);

check(
  "L9 formatoHoras: 225 min → 3,8 h en las dos copias",
  informe.formatoHoras(225) === "3,8 h" && portal.formatoHoras(225) === "3,8 h",
  `${informe.formatoHoras(225)} / ${portal.formatoHoras(225)}`
);
check(
  "L10 el cero y la basura no rompen el formateo",
  informe.formatoHoras(0) === "0,0 h" && informe.formatoHoras(NaN) === "0,0 h",
  `${informe.formatoHoras(0)} / ${informe.formatoHoras(NaN)}`
);

// mapPorPosicion: la ultima fila de una posicion gana, y el indice se consulta
// por numero.
const idx = informe.mapPorPosicion([
  { posicion: 3, minutos: 60, videos: 1, flagged: 0, bonus: 0 },
  { posicion: 7, minutos: 30, videos: 1, flagged: 0, bonus: 0 },
]);
check("M1 mapPorPosicion indexa por número", idx.get(3)?.minutos === 60 && idx.get(7)?.minutos === 30);
check("M2 una posición sin fila no está en el índice", idx.get(1) === undefined && idx.get(4) === undefined);
check(
  "M3 la posición llega como TEXTO del RPC y aun así indexa por número",
  informe.mapPorPosicion([{ posicion: "14", minutos: 10, videos: 1, flagged: 0, bonus: 0 }]).get(14)?.minutos === 10
);

/** La regla del SQL, palabra por palabra: sin digitos al final => posicion 1. */
function posicionSql(label) {
  const n = String(label ?? "").trim();
  const m = regexSql ? n.match(regexSql) : null;
  return m ? parseInt(m[1], 10) : 1;
}

// ---------------------------------------------------------------------------
// 6. EL CORTE DEL DIA EN SQL: estricto, y sin la cola de la noche anterior
//
// El dia del informe corre de D-1 20:01 a D 20:00 (ver _verify_corte_dia.mjs),
// pero Minute trae `video_date` como fecha de CALENDARIO. Fusionarlos seria
// exactamente el error que la migracion ...060 corrigio para otro origen: la
// cola de la noche de D-1 acabaria sumada a las horas de D. Lo unico honesto es
// quedarse con el dia D, y eso es una igualdad estricta.
//
// Se guarda por TEXTO porque el fallo no se ve: una version con BETWEEN o con
// `>= v_fecha - 1` sigue devolviendo filas y nadie notaria el dia de mas.
// ---------------------------------------------------------------------------
check(
  "D1 el corte es una igualdad estricta: `video_date = v_fecha`",
  /WHERE\s+video_date\s*=\s*v_fecha/i.test(sql),
  "no se encontro 'WHERE video_date = v_fecha'"
);
check(
  "D2 el corte NO usa BETWEEN ni rangos sobre video_date",
  !/video_date\s*(BETWEEN|>=|<=|>|<)/i.test(sql),
  "hay un operador de rango sobre video_date"
);
// Los comentarios se limpian antes de buscar: la propia migracion EXPLICA por que
// no usa CURRENT_DATE, asi que buscar la palabra en el archivo daria un falso
// positivo sobre una linea que es solo texto.
const sqlSinComentarios = sql.replace(/--[^\n]*/g, "");
check(
  "D3 la fecha cae a Caracas y NO a CURRENT_DATE (UTC) del servidor",
  /now\(\)\s+AT\s+TIME\s+ZONE\s+'America\/Caracas'/i.test(sqlSinComentarios) &&
    !/CURRENT_DATE/i.test(sqlSinComentarios)
);
check(
  "D4 solo se lee `row_type = 'daily_summary'` para los minutos (no se mezclan video y resumen)",
  /row_type\s*=\s*'daily_summary'/i.test(sql),
  "falta el filtro de row_type"
);
check(
  "D5 la RPC se concede a `anon`: informediario no tiene sesion",
  /GRANT\s+EXECUTE[\s\S]*?\bTO\b[\s\S]*?\banon\b/i.test(sql),
  "no se encontro el GRANT a anon"
);
check(
  "D6 la RPC NO publica `user_email` (privacidad: informediario va con clave anon)",
  !/jsonb_build_object[\s\S]*?'user_email'/i.test(sql),
  "user_email aparece en el jsonb de salida"
);
check(
  "D7 la RPC es de solo lectura (no hay INSERT/UPDATE/DELETE)",
  !/\b(INSERT\s+INTO|UPDATE\s+public\.|DELETE\s+FROM)\b/i.test(sql.replace(/--[^\n]*/g, "")),
  "aparece una escritura"
);

// ---------------------------------------------------------------------------
// 7. DE PUNTA A PUNTA: el motor del informe
//
// Es la prueba que de verdad importa, porque cubre el riesgo real: que los
// minutos de una posicion acaben en la tarjeta de otra persona. Lo de arriba
// verifica la REGLA; esto verifica el USO de la regla.
// ---------------------------------------------------------------------------
const { construirInforme, aplicarCorte, describirCorte } = await cargar("aitrainer/informediario/src/lib/metricas.ts");

const roster = (nombres) =>
  nombres.map((nombre) => ({
    nombre,
    supervisor: "Carian Silvera",
    suppervisot_id: null,
    estado: "activo",
    head_mount: "entregado",
    elegible: true,
    motivo_exclusion: null,
    whatsapp: null,
    correo_institucional: null,
    participante_id: null,
    buzon_creado: true,
    clave_lista: true,
    que_falta: null,
    horas_aprobadas: "0",
    no_aprobadas: "0",
    prev_month: null,
    updated_at: null,
  }));

const DIA = "2026-10-02";
// El equipo mezcla a proposito los casos que importan: dos marcadores numerados
// (uno de ellos SIN produccion), el marcador base, y dos personas reales.
const EQUIPO = roster([
  "Asesor Comercial 003", // tiene cuenta, produjo
  "Asesor Comercial 008", // tiene cuenta, en CERO
  "Asesor Comercial", // el 001: sin fila de Minute
  "Ana Trabajo", // persona real
  "Alejandro Davila Comercial", // persona real con "Comercial" pegado
]);

/** Una fila de get_minute_dia tal cual la devuelve el RPC. */
const filaMinute = (posicion, minutos, videos, extra = {}) => ({
  posicion,
  user_label: posicion === 1 ? "Asesor Comercial" : `Asesor Comercial ${posicion}`,
  organizacion: "BYP",
  video_date: DIA,
  minutos,
  sesiones: 1,
  videos,
  aprobados: videos,
  flagged: 0,
  bonus: 0,
  tareas: 1,
  minutos_video: minutos,
  calidad: null,
  logged_in_today: true,
  last_activity_at: null,
  ...extra,
});

const MINUTE = [
  filaMinute(3, 225, 2), // 3,8 h
  filaMinute(8, 0, 0, { logged_in_today: false }), // existe la cuenta, cero produccion
];

const base = { fecha: DIA, roster: EQUIPO, podioHoy: [], informeHoy: [], daily: [], informe7d: [] };
const motor = (minute, minuteOk) => construirInforme({ ...base, minute, minuteOk });

const r = motor(MINUTE, true);
const porNombreInforme = new Map(r.filas.map((f) => [f.nombre, f]));

const m3 = porNombreInforme.get("Asesor Comercial 003");
const m8 = porNombreInforme.get("Asesor Comercial 008");
const m1 = porNombreInforme.get("Asesor Comercial");
const ana = porNombreInforme.get("Ana Trabajo");
const ale = porNombreInforme.get("Alejandro Davila Comercial");

check("E1 el puesto 3 recibe LOS MINUTOS DEL PUESTO 3", m3?.minuteMinutos === 225, String(m3?.minuteMinutos));
check("E1b y sus videos también son los del puesto 3", m3?.minuteVideos === 2, String(m3?.minuteVideos));
check(
  "E2 el puesto 3 NO recibe los minutos del puesto 1",
  m1?.minuteMinutos === null && m3?.minuteMinutos !== m1?.minuteMinutos,
  `p1=${m1?.minuteMinutos} p3=${m3?.minuteMinutos}`
);
check(
  "E3 el marcador base (puesto 1) SIN fila queda en null, no en 0",
  m1?.minuteMinutos === null && m1?.minuteVideos === null,
  `${m1?.minuteMinutos} / ${m1?.minuteVideos}`
);
check(
  "E4 una cuenta con CERO produccion queda en 0 (hay dato), no en null",
  m8?.minuteMinutos === 0 && m8?.minuteVideos === 0,
  `${m8?.minuteMinutos} / ${m8?.minuteVideos}`
);
check(
  "E5 null (no lo sabemos) y 0 (no produjo) son DISTINTOS en la fila",
  m1?.minuteMinutos === null && m8?.minuteMinutos === 0 && m1?.minuteMinutos !== m8?.minuteMinutos
);
check(
  "E6 una persona REAL no recibe Minute aunque exista la fila del puesto 1",
  ana?.minuteMinutos === null && ana?.minuteVideos === null,
  `${ana?.minuteMinutos} / ${ana?.minuteVideos}`
);
check(
  "E7 un nombre real con 'Comercial' pegado tampoco entra al cruce",
  ale?.minuteMinutos === null && ale?.minuteVideos === null,
  `${ale?.minuteMinutos} / ${ale?.minuteVideos}`
);
check(
  "E8 la etiqueta de la cuenta se guarda para poder auditar el cruce",
  m3?.minuteLabel === "Asesor Comercial 3" && m1?.minuteLabel === null,
  `${m3?.minuteLabel} / ${m1?.minuteLabel}`
);

// --- Los agregados del KPI -------------------------------------------------
check("E9 minuteCuentas cuenta las FILAS de la RPC, no los agentes", r.kpis.minuteCuentas === 2, String(r.kpis.minuteCuentas));
check(
  "E10 minuteConActividad cuenta solo las que produjeron (la de cero no)",
  r.kpis.minuteConActividad === 1,
  String(r.kpis.minuteConActividad)
);
check("E11 minuteMinutos suma los minutos de las cuentas", r.kpis.minuteMinutos === 225, String(r.kpis.minuteMinutos));
check("E12 minuteFlagged se agrega", r.kpis.minuteFlagged === 0, String(r.kpis.minuteFlagged));

// --- El interruptor: "ok y vacio" y "caido" son cosas distintas ------------
const rVacio = motor([], true);
check(
  "E13 'nadie produjo' (ok=true, 0 filas) SÍ pinta el bloque, en cero",
  rVacio.kpis.minuteOk === true && rVacio.kpis.minuteCuentas === 0 && rVacio.kpis.minuteMinutos === 0,
  `ok=${rVacio.kpis.minuteOk} cuentas=${rVacio.kpis.minuteCuentas}`
);

const rCaido = motor([], false);
check(
  "E14 la RPC caida (ok=false) APAGA el bloque: no se pinta un cero que no se sabe",
  rCaido.kpis.minuteOk === false,
  String(rCaido.kpis.minuteOk)
);
check("E15 sin dato (`minute` ausente) tambien apaga el bloque", motor(undefined, undefined).kpis.minuteOk === false);
check(
  "E16 con la RPC caida las filas quedan en null, sin un 0 que acuse",
  rCaido.filas.every((f) => f.minuteMinutos === null)
);
check(
  "E17 el motor NO suma los minutos de Minute a las horas del portal",
  r.kpis.horasHechas === 0 && r.kpis.minuteMinutos === 225,
  `horas=${r.kpis.horasHechas} minute=${r.kpis.minuteMinutos}`
);

// --- Los cortes nuevos ------------------------------------------------------
const ctx = { diasRestantes: 2 };
const conMinute = aplicarCorte(r.filas, "conMinute", ctx).map((f) => f.nombre);
const sinMinute = aplicarCorte(r.filas, "sinMinute", ctx).map((f) => f.nombre);

check(
  "E18 el corte 'conMinute' trae solo a quien produjo",
  conMinute.length === 1 && conMinute[0] === "Asesor Comercial 003",
  conMinute.join(", ")
);
check(
  "E19 el corte 'sinMinute' trae a la cuenta en cero, y NO a quien no tiene cuenta",
  sinMinute.length === 1 && sinMinute[0] === "Asesor Comercial 008",
  sinMinute.join(", ")
);
check(
  "E20 los dos cortes no se solapan",
  conMinute.every((n) => !sinMinute.includes(n))
);
check(
  "E21 los dos cortes tienen título y regla (un listado sin regla es una acusación)",
  Boolean(describirCorte("conMinute", ctx).titulo && describirCorte("conMinute", ctx).regla) &&
    Boolean(describirCorte("sinMinute", ctx).titulo && describirCorte("sinMinute", ctx).regla)
);

// El orden de 'conMinute' es por minutos desc. Con un solo elemento no probaria
// nada, asi que se arma un equipo con TRES puestos que produjeron, cada uno con
// una cifra distinta. (El roster tiene que traer los puestos: una fila de
// Minute de la posicion 2 no inventa la fila 002 si nadie la tiene en el padron.)
const EQUIPO_ORDEN = roster(["Asesor Comercial 002", "Asesor Comercial 003", "Asesor Comercial 004"]);
const rOrden = construirInforme({
  ...base,
  roster: EQUIPO_ORDEN,
  minute: [filaMinute(2, 60, 1), filaMinute(3, 225, 2), filaMinute(4, 120, 1)],
  minuteOk: true,
});
const ordenDesc = aplicarCorte(rOrden.filas, "conMinute", ctx).map((f) => f.minuteMinutos);
check(
  "E22 'conMinute' ordena de mayor a menor",
  JSON.stringify(ordenDesc) === JSON.stringify([225, 120, 60]),
  JSON.stringify(ordenDesc)
);

// Y el caso que el orden tiene que aguantar: un puesto con CERO y dos que
// produjeron. Un null NO puede colarse arriba como si fuera el que mas produjo,
// y el cero tiene que quedar al final, no en medio.
const rMezcla = construirInforme({
  ...base,
  roster: roster(["Asesor Comercial 002", "Asesor Comercial 003", "Asesor Comercial 004"]),
  minute: [filaMinute(2, 0, 0), filaMinute(3, 225, 2), filaMinute(4, 30, 1)],
  minuteOk: true,
});
const descMezcla = aplicarCorte(rMezcla.filas, "conMinute", ctx).map((f) => f.minuteMinutos);
check(
  "E23 'conMinute' excluye el puesto en cero y ordena al que más produjo primero",
  descMezcla.join(",") === "225,30",
  JSON.stringify(descMezcla)
);
const ascMezcla = aplicarCorte(rMezcla.filas, "sinMinute", ctx).map((f) => f.minuteMinutos);
check(
  "E24 'sinMinute' ordena de menor a mayor y excluye a los que produjeron",
  JSON.stringify(ascMezcla) === JSON.stringify([0]),
  JSON.stringify(ascMezcla)
);

// Y el caso limite del desempate: sin cuenta de Minute (`null`) NUNCA debe
// entrar en un corte, ni aparecer como el mas producedor.
const rSinCuenta = motor(MINUTE, true);
check(
  "E25 las filas sin cuenta (null) no entran en ninguno de los dos cortes",
  aplicarCorte(rSinCuenta.filas, "conMinute", ctx).length === 1 &&
    aplicarCorte(rSinCuenta.filas, "sinMinute", ctx).length === 1,
  `${aplicarCorte(rSinCuenta.filas, "conMinute", ctx).length} / ${aplicarCorte(rSinCuenta.filas, "sinMinute", ctx).length}`
);

// ---------------------------------------------------------------------------
// 8. El texto del reporte de WhatsApp
//
// Se comprueba sobre la SALIDA real y no sobre el codigo, porque lo que puede
// salir mal es una linea que se lee mal en el telefono.
// ---------------------------------------------------------------------------
const { reporteWhatsApp, resumenWhatsApp } = await cargar("aitrainer/informediario/src/lib/reporte.ts");

const conMin = reporteWhatsApp({ kpis: r.kpis, filas: r.filas, supervisores: [] });
const sinMin = reporteWhatsApp({ kpis: rCaido.kpis, filas: rCaido.filas, supervisores: [] });

check("W1 el reporte trae la sección de Minute", conMin.includes("*MINUTE"), "");
check("W2 dice de cuántas cuentas salen los minutos", conMin.includes("1 de 2 cuentas con actividad"), "");
check("W3 da las horas de video", conMin.includes("3,8 h"), "");
check("W4 lleva la advertencia del día de CALENDARIO", /d[ií]a de CALENDARIO/i.test(conMin), "");
check(
  "W5 lleva la advertencia de la ventana 06:00-21:00 y que la cifra es un MÍNIMO",
  conMin.includes("06:00 a 21:00") && /m[ií]nimo/i.test(conMin),
  ""
);
check(
  "W6 nombra a los que produjeron, con su desglose",
  /Asesor Comercial 003/.test(conMin) && conMin.includes("2 videos"),
  ""
);
check(
  "W7 con la RPC caída el reporte NO tiene sección de Minute (mejor omitir que afirmar)",
  !sinMin.includes("*MINUTE"),
  ""
);
check("W8 y NO cita minute_scrapper como fuente", !sinMin.includes("minute_scrapper"), "");
check("W9 cuando respondió, SÍ la cita", conMin.includes("minute_scrapper"), "");

const cortoConMin = resumenWhatsApp({ kpis: r.kpis, filas: r.filas, supervisores: [] });
const cortoSinMin = resumenWhatsApp({ kpis: rCaido.kpis, filas: rCaido.filas, supervisores: [] });
check("W10 el resumen corto trae una línea de Minute", cortoConMin.includes("Minute:"), "");
check("W11 y ahí la cifra va marcada como MÍNIMO", /\(m[ií]nimo/i.test(cortoConMin), cortoConMin);
check(
  "W12 con la RPC caída el resumen corto no inventa una línea de Minute",
  !cortoSinMin.includes("Minute:"),
  ""
);

console.log("");
console.log(`== ${ok} PASS · ${fallos} FAIL ==`);
process.exit(fallos === 0 ? 0 : 1);

