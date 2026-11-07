/**
 * Verificacion del drill-down de los KPI (aitrainer/informediario).
 *
 * Que existe: las tarjetas de la franja son numeros SIN NOMBRE, y con un clic
 * abren la lista de quienes son. El riesgo real de esta pieza no es que falle
 * al abrir, es que el numero y la lista dejen de CONTAR LO MISMO sin que nadie
 * lo note ("Meta 5h hoy: 31" y una lista de 29 son dos verdades distintas y la
 * segunda llega al grupo de WhatsApp).
 *
 * Por eso estos casos atacan el invariante: para cada corte, el largo de la
 * lista debe igualar el KPI que pinta la tarjeta.
 *
 * Uso: node scripts/_verify_cortes_informe.mjs
 */
import { buildSync } from "esbuild";

const salida = buildSync({
  entryPoints: ["aitrainer/informediario/src/lib/metricas.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const mod = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

/**
 * Las metas se leen de lib/fechas.ts y NO de metricas.ts: metricas las importa
 * pero no las reexporta, asi que pedirlas ahi daria undefined y la comparacion
 * manual daria NaN (que compara falso contra todo y hace pasar cualquier caso).
 */
const metas = await import(
  "data:text/javascript;base64," +
    Buffer.from(
      buildSync({
        entryPoints: ["aitrainer/informediario/src/lib/fechas.ts"],
        bundle: true,
        format: "esm",
        platform: "neutral",
        target: "es2020",
        write: false,
        logLevel: "silent",
      }).outputFiles[0].text
    ).toString("base64")
);

const { aplicarCorte, describirCorte, enRiesgoSemanal } = mod;
const { META_DIARIA_HORAS, META_SEMANAL_HORAS } = metas;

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

check("las metas vienen definidas (mismo 5 h / 25 h del negocio)",
  META_DIARIA_HORAS === 5 && META_SEMANAL_HORAS === 25,
  `${META_DIARIA_HORAS} / ${META_SEMANAL_HORAS}`);

/** Fila minima del tablero. */
function fila(n, horasHoy, horasSemana, extra = {}) {
  const tieneCheckin = extra.tieneCheckin ?? horasHoy > 0;
  return {
    nombre: n,
    supervisor: extra.supervisor ?? "Sup A",
    estado: "activo",
    semaforo: tieneCheckin || horasHoy > 0 ? "verde" : "rojo",
    tieneCheckin,
    tieneHoras: horasHoy > 0,
    horasHoy,
    horasProyectadas: extra.horasProyectadas ?? null,
    tareasProyectadas: null,
    horaInicio: null,
    checkinAt: tieneCheckin ? "2026-09-29T12:00:00Z" : null,
    recolectorRaw: null,
    justificacion: extra.justificacion ?? null,
    justificacionAt: null,
    horasSemana,
    diasSemana: 0,
    diasSinCheckin7: 0,
    rankHoy: null,
    qcHoy: null,
    provisional: false,
    whatsapp: null,
  };
}

const DIAS = 4;
const ctx = { diasRestantes: DIAS };

const filas = [
  // Llegó a la meta diaria (5 h)
  fila("Ana Alcanzo", 6.2, 18),
  fila("Bruno Meta", 5, 12),
  // Produjo pero no avisó: verde igual (las dos señales cuentan)
  fila("Carla Sin Aviso", 3.4, 9, { tieneCheckin: false }),
  // Bajo la meta, con horas
  fila("Diego Bajo", 2.1, 7),
  // Sin registro y sin justificar
  fila("Eva Nada", 0, 0, { tieneCheckin: false }),
  // Sin registro pero justificada
  fila("Fede Nada", 0, 1, { tieneCheckin: false, justificacion: "Sin internet" }),
  // Cerró la semana (25 h)
  fila("Gaby Cierra", 7, 25),
  // A salvo: 20 + 5*4 = 40 >= 25 -> NO está en riesgo
  fila("Hugo A salvo", 5, 20),
  // En riesgo: 3 + 5*4 = 23 < 25
  fila("Iris Riesgo", 1, 3),
  // Marcador de posición (no debe entrar en los cortes de personas)
  fila("Asesor Comercial 001", 0, 0, { tieneCheckin: false }),
];

const n = (c) => aplicarCorte(filas, c, ctx).length;
const nombres = (c) => aplicarCorte(filas, c, ctx).map((f) => f.nombre).join(",");

// --- El invariante central: tarjeta y listado cuentan lo mismo -------------
// Repaso del grupo de prueba (10 filas):
//   metaDiaria (>=5 h)  -> Ana 6.2 · Bruno 5 · Gaby 7 · Hugo 5        = 4
//   verdes (con login)  -> Ana, Bruno, Carla, Diego, Gaby, Hugo, Iris = 7
//   rojos (sin login)   -> Eva, Fede y el marcador "Asesor Comercial"  = 3
//   sin justificar     -> Eva y el marcador                            = 2
// Carla cuenta como verde sin check-in: produjo 3.4 h y ESO la pone verde.
check("metaDiaria = los 4 que tienen >= 5 h", n("metaDiaria") === 4, `dio ${n("metaDiaria")}`);
check(
  "metaDiaria lista a los cuatro, de mas a menos horas de hoy",
  nombres("metaDiaria") === "Gaby Cierra,Ana Alcanzo,Hugo A salvo,Bruno Meta",
  nombres("metaDiaria")
);
check("faltanMetaHoy = 6", n("faltanMetaHoy") === 6, `dio ${n("faltanMetaHoy")}`);
check(
  "metaDiaria + faltanMetaHoy = total",
  n("metaDiaria") + n("faltanMetaHoy") === filas.length
);
check(
  "conLogin = 7 (quien produjo sin avisar también cuenta)",
  n("conLogin") === 7,
  `dio ${n("conLogin")}`
);
check(
  "conLogin incluye a quien produzjo 3.4 h sin mandar check-in",
  nombres("conLogin").includes("Carla Sin Aviso")
);
check("sinLogin = 3 rojos", n("sinLogin") === 3, `dio ${n("sinLogin")}`);
check("sinJustificar = 2 (Eva y el marcador)", n("sinJustificar") === 2, `dio ${n("sinJustificar")}`);
check("sinCheckin = 4 (incluye al que produjo sin avisar)", n("sinCheckin") === 4, `dio ${n("sinCheckin")}`);
check("conCheckin + sinCheckin = total", n("conCheckin") + n("sinCheckin") === filas.length);
check("todos = todos", n("todos") === filas.length);
check("metaSemanal = 1 (Gaby, 25 h)", n("metaSemanal") === 1, `dio ${n("metaSemanal")}`);

// --- La regla de riesgo tiene que ser la MISMA del KPI ---------------------
const riesgoManual = filas.filter(
  (f) => f.horasSemana + META_DIARIA_HORAS * DIAS < META_SEMANAL_HORAS
);
check(
  "riesgo = el KPI enRiesgoSemanal, no otra regla",
  n("riesgo") === riesgoManual.length,
  `corte ${n("riesgo")} vs manual ${riesgoManual.length}`
);
check(
  "riesgo deja fuera a quien ya puede llegar (20 + 5*4)",
  !nombres("riesgo").includes("Hugo A salvo")
);
check(
  "riesgo incluye a quien no llega (3 + 5*4 = 23)",
  nombres("riesgo").includes("Iris Riesgo")
);
check(
  "enRiesgoSemanal coincide con aplicarCorte(riesgo)",
  filas.filter((f) => enRiesgoSemanal(f, DIAS)).length === n("riesgo")
);

// --- El orden importa: primero el peor cuando hay que corregir -------------
const sinLogin = aplicarCorte(filas, "sinLogin", ctx).map((f) => f.horasHoy);
check(
  "sinLogin ordena de menos a mas horas",
  sinLogin.every((h, i) => i === 0 || sinLogin[i - 1] <= h),
  sinLogin.join(",")
);
const meta = aplicarCorte(filas, "metaDiaria", ctx).map((f) => f.horasHoy);
check(
  "metaDiaria ordena de mas a menos horas",
  meta.every((h, i) => i === 0 || meta[i - 1] >= h),
  meta.join(",")
);

// --- El desempate: a igualdad de hoy, manda el mas atras en la semana ------
const iguales = aplicarCorte(filas, "metaDiaria", ctx);
check(
  "desempate por horas de semana",
  iguales.length < 2 || iguales[0].horasSemana >= iguales[1].horasSemana
);

// --- Cada corte declara su contraparte y su regla --------------------------
for (const c of ["conLogin", "sinLogin", "conCheckin", "metaDiaria", "metaSemanal", "riesgo"]) {
  const d = describirCorte(c, ctx);
  check(`${c} declara contraparte`, Boolean(d.contraparte?.clave));
  check(`${c} declara su regla en palabras`, (d.regla ?? "").length > 20);
}

// --- La contraparte es el complemento, no otro grupo -----------------------
const calisten = aplicarCorte(filas, "metaDiaria", ctx);
const faltan = aplicarCorte(filas, "faltanMetaHoy", ctx);
check(
  "metaDiaria y faltanMetaHoy son disjuntos",
  calisten.every((a) => !faltan.some((b) => b.nombre === a.nombre))
);
check(
  "metaDiaria y faltanMetaHoy cubren el informe",
  calisten.length + faltan.length === filas.length
);

// --- aplicarCorte NO debe mutar el arreglo original ------------------------
const snapshot = filas.map((f) => f.nombre).join("|");
aplicarCorte(filas, "metaDiaria", ctx);
check("aplicarCorte no reordena el informe original", filas.map((f) => f.nombre).join("|") === snapshot);

// --- Cerrar en 5 h no cuenta como "faltan": es ">=", no ">" -----------------
check("5.0 h cuenta como cumplida (borde inclusivo)", aplicarCorte([fila("Exacta", 5, 0)], "metaDiaria", ctx).length === 1);
check("4.9 h no cuenta como cumplida", aplicarCorte([fila("Casi", 4.9, 0)], "metaDiaria", ctx).length === 0);
check("25.0 h cuenta como meta semanal (borde inclusivo)", aplicarCorte([fila("Cierra", 1, 25)], "metaSemanal", ctx).length === 1);

// --- Informe vacío: ninguna tarjeta debe romper ----------------------------
check("corte sobre informe vacío devuelve vacío", aplicarCorte([], "metaDiaria", ctx).length === 0);
// Con la semana ya cerrada quedan 0 días: 24 h ya no alcanzan 25 h, así que
// SÍ está en riesgo. Comprueba el borde, no que "no truene".
check("con 0 días restantes, 24 h no alcanza: está en riesgo", enRiesgoSemanal(fila("X", 1, 24), 0) === true);
check("con 0 días restantes, 25 h exactas NO está en riesgo", enRiesgoSemanal(fila("Z", 1, 25), 0) === false);
check("con 1 día restante, 19 h no alcanza", enRiesgoSemanal(fila("Y", 1, 19), 1) === true);
check("con 1 día restante, 20 h alcanza (20+5=25)", enRiesgoSemanal(fila("W", 1, 20), 1) === false);

console.log(`\n${fallos === 0 ? "TODO OK" : `${fallos} FALLOS`} — ${ok} pruebas`);
process.exit(fallos === 0 ? 0 : 1);