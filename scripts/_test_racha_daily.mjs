/**
 * Prueba la lógica de aitrainer/podio/src/utils/rachaDaily.ts con datos
 * derivados de producción, para confirmar que los tres bugs del modelo viejo
 * quedaron atrás:
 *
 *   1. Correcciones de QC que bajaban el acumulado: el día ya no puede dar
 *      negativo ni quedar en 0 por un delta negativo.
 *   2. El desfase del snapshot de la 01:13: cada fecha habla de sí misma.
 *   3. El recorte por CURRENT_DATE en UTC: no aparece en el cálculo.
 *
 * Además verifica que las horas del mes NO se tomen de daily_podio mientras
 * el mes no esté cubierto (eso sería un recorte salarial silencioso).
 */
import { buildSync } from "esbuild";
import { readFileSync } from "fs";

// Se empaqueta el módulo con esbuild para que sus imports relativos
// (./racha, ../types) se resuelvan, y se carga como data: URL.
const salida = buildSync({
  entryPoints: ["aitrainer/podio/src/utils/rachaDaily.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const daily = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

// --- Fixtures ---------------------------------------------------------------
// Replican la forma de get_podio_daily() (snake_case, numeric como string).
const fila = (fecha, nombre, horas, qc = 0) => ({
  fecha,
  nombre,
  horas_del_dia: String(horas),
  qc_efectivo: String(qc),
  qc_ultima_fecha: qc > 0 ? fecha : null,
});

const NOMBRE = "Wendy Samantha Lovera Hernandez";
const member = { nombre: NOMBRE, horas_aprobadas: "44.6", prev_month: null };
const clave = (n) => daily.normalizarNombre(n);

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}`);
  if (!ok) failed++;
};

// Momento fijo: sábado 2026-09-26 12:00 Caracas. La semana de racha va del
// lunes 21/09 al domingo 27/09, así que el 27 todavía no ocurrió.
const AHORA = new Date("2026-09-26T16:00:00Z");

// --- 1) Correcciones de QC --------------------------------------------------
// El 22/09 el acumulado bajó de 46.4 a 40.5 (corrección de QC). Con el modelo
// viejo eso rendía 0.0h para ese día. Con daily_podio el día trae su propio
// dato y no hay diferencias que puedan dar negativo.
const conCorreccion = [
  fila("2026-09-21", NOMBRE, 1.1),
  fila("2026-09-22", NOMBRE, 0.8), // el día de la corrección
  fila("2026-09-23", NOMBRE, 4.1),
  fila("2026-09-24", NOMBRE, 0.0), // sin producción: 0 real
  fila("2026-09-25", NOMBRE, 4.0),
  fila("2026-09-26", NOMBRE, 0.0), // sábado
];
const s1 = daily.indexarDaily(conCorreccion);
const r1 = daily.computeRachaDaily(member, s1.get(clave(NOMBRE)), undefined, AHORA);
const dia22 = r1.dias.find((d) => d.fecha === "2026-09-22");
check(!!dia22 && Math.abs(dia22.horas - 0.8) < 1e-9,
  `el día de la corrección de QC conserva sus 0.8h (viejo: 0.0h) -> ${dia22?.horas}`);
check(r1.dias.every((d) => d.horas >= 0), "ningún día queda en negativo");
check(Math.abs(r1.horasSemana - 10.0) < 1e-6,
  `la semana suma solo los días transcurridos (10.0h) -> ${r1.horasSemana.toFixed(2)}`);

// --- 2) Desfase del snapshot de la 01:13 -----------------------------------
check(r1.horasHoy === 0, `el hoy sin producción vale 0, sin arrastrar el acumulado -> ${r1.horasHoy}`);

// --- 3) Racha de días consecutivos -----------------------------------------
// 21, 22, 23 tienen producción; 24 y 26 no. Mirando desde el 23 (miércoles),
// la racha son 3 días: 23, 22 y 21. Mirando desde el 26 (que no produjo) la
// racha es 0, porque la cadena está rota: ese es el comportamiento correcto.
const r1b = daily.computeRachaDaily(member, s1.get(clave(NOMBRE)), undefined,
  new Date("2026-09-23T16:00:00Z"));
check(r1b.rachaDias === 3, `racha de días consecutivos = 3 (21, 22, 23) -> ${r1b.rachaDias}`);
check(r1.rachaDias === 0, `racha rota tras un día sin producción = 0 -> ${r1.rachaDias}`);

// --- 4) QC visible ---------------------------------------------------------
// La serie tiene que estar COMPLETA en la semana: con un hueco, `medirSemana`
// devuelve no evaluable y no se afirma nada (ver test 7). Por eso van todos
// los días, con 0 en los que no hubo producción.
const conQc = [
  fila("2026-09-21", NOMBRE, 2.0),
  fila("2026-09-22", NOMBRE, 1.0),
  fila("2026-09-23", NOMBRE, 1.0),
  fila("2026-09-24", NOMBRE, 0.0),
  fila("2026-09-25", NOMBRE, 4.0, 6.8),
  fila("2026-09-26", NOMBRE, 0.0),
];
const s2 = daily.indexarDaily(conQc);
const r2 = daily.computeRachaDaily(member, s2.get(clave(NOMBRE)),
  { nombre: NOMBRE, horas_mes: 8, horas_qc: 6.8, dias_produccion: 4, cobertura_desde: "2026-09-21", dias_cubiertos: 6, mes_cubierto: false }, AHORA);
check(Math.abs(r2.qc.horasSemana - 6.8) < 1e-9,
  `el QC de la semana se expone (6.8h, antes invisible) -> ${r2.qc.horasSemana}`);
check(Math.abs(r2.horasSemanaProyectado - (r2.horasSemana + 6.8)) < 1e-9,
  `el proyectado suma aprobado + QC -> ${r2.horasSemanaProyectado.toFixed(1)}h`);

// --- 5) Cobertura del mes: NO underpagar -----------------------------------
// Caso real de producción: daily_podio arranca el 13/09, no el día 1.
// horas_mes de daily_podio (23.8) es MENOR que el acumulado vivo (44.6). Si se
// usara, el sueldo de Wendy caería a la mitad sin ningún error visible.
const mesParcial = { nombre: NOMBRE, horas_mes: 23.8, horas_qc: 13.6, dias_produccion: 11, cobertura_desde: "2026-09-13", dias_cubiertos: 14, mes_cubierto: false };
const r3 = daily.computeRachaDaily(member, undefined, mesParcial, AHORA);
check(Math.abs(r3.horasMes - 44.6) < 1e-9,
  `con el mes SIN cubrir se usa el valor vivo (44.6h), no el piso de daily_podio -> ${r3.horasMes}`);

// Con el mes cubierto, sí manda la suma de daily_podio.
const r4 = daily.computeRachaDaily(member, undefined, { ...mesParcial, horas_mes: 47.2, mes_cubierto: true }, AHORA);
check(Math.abs(r4.horasMes - 47.2) < 1e-9,
  `con el mes cubierto manda daily_podio (47.2h) -> ${r4.horasMes}`);

// --- 6) prev_month sigue respetado como respaldo ---------------------------
const r5 = daily.computeRachaDaily({ ...member, prev_month: "10" }, undefined, undefined, AHORA);
check(Math.abs(r5.horasMes - 34.6) < 1e-9, `el respaldo descuenta prev_month (44.6 - 10) -> ${r5.horasMes}`);

// --- 7) Huecos: no se afirma lo que los datos no sostienen -----------------
const conHueco = [fila("2026-09-21", NOMBRE, 5.0), fila("2026-09-22", NOMBRE, 5.0)];
const s7 = daily.indexarDaily(conHueco);
const r6 = daily.computeRachaDaily(member, s7.get(clave(NOMBRE)), undefined, AHORA);
check(r6.dias.find((d) => d.fecha === "2026-09-24")?.sinDatos === true,
  "un día sin fila se marca sinDatos, no como 0 de producción");
check(r6.semanasCerradas.every((s) => !s.evaluable || s.horas > 0),
  "ninguna semana cerrada se marca en 0 por falta de datos");

// --- 8) Coincidencia de nombres con tildes ---------------------------------
const conTilde = [fila("2026-09-21", "Iliannys Álvarez", 6.0), fila("2026-09-22", "Iliannys Álvarez", 6.0)];
const s8 = daily.indexarDaily(conTilde);
check(!!s8.get(clave("Iliannys Álvarez")),
  "el nombre con tilde se indexa y se encuentra normalizado");

// --- 9) El día provisional no rompe la racha --------------------------------
// Caso REAL del 26/09: la fila de todo el equipo venía con es_provisional=true
// y 0h porque la jornada seguía en curso. Con el cálculo ingenuo, los 123
// agentes del equipo quedaban con rachaDias=0 a mediodía de un sábado.
const conProvisional = [
  { ...fila("2026-09-24", NOMBRE, 5.0), es_provisional: false },
  { ...fila("2026-09-25", NOMBRE, 4.0), es_provisional: false },
  { ...fila("2026-09-26", NOMBRE, 0.0), es_provisional: true },
];
const s9 = daily.indexarDaily(conProvisional);
const r9 = daily.computeRachaDaily(member, s9.get(clave(NOMBRE)), undefined, AHORA);
check(r9.rachaDias === 2,
  `un hoy provisional con 0h NO borra la racha (queda en 2) -> ${r9.rachaDias}`);

// Y si el día confirmado tampoco tiene producción, ahí sí se corta.
const r10 = daily.computeRachaDaily(member, s9.get(clave(NOMBRE)), undefined,
  new Date("2026-09-25T16:00:00Z"));
check(r10.rachaDias === 2, `con el 24 y 25 confirmados la racha es 2 -> ${r10.rachaDias}`);

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);

// --- 9) CONTRASTE CON PRODUCCIÓN -------------------------------------------
// Si hay un volcado de get_podio_daily en podio_daily_dump.json, se corre la
// racha sobre los datos reales del equipo y se imprime el tablero. Sirve para
// confirmar que la página va a mostrar horas, no ceros.
try {
  const volcado = JSON.parse(readFileSync("scripts/podio_daily_dump.json", "utf8"));
  const equipo = volcado.members;
  const mapa = daily.construirRachaDailyMap(equipo, volcado.daily, volcado.mes, new Date());
  const filas = [...mapa.entries()]
    .map(([nombre, r]) => ({ nombre, r }))
    .sort((a, b) => b.r.horasSemana - a.r.horasSemana);
  console.log(`\n=== TABLERO REAL (${filas.length} agentes) ===`);
  console.log("nombre                              sem   qc  proy  rachaD  estado");
  for (const { nombre, r } of filas.slice(0, 12)) {
    const corto = nombre.length > 30 ? nombre.slice(0, 29) + "…" : nombre.padEnd(30);
    console.log(
      `${corto} ${r.horasSemana.toFixed(1).padStart(5)} ${r.qc.horasSemana.toFixed(1).padStart(5)} ` +
        `${r.horasSemanaProyectado.toFixed(1).padStart(5)} ${String(r.rachaDias).padStart(7)}  ${r.estadoSemana}`
    );
  }
  const conQc = filas.filter((f) => f.r.qc.horasSemana > 0);
  const enRacha = filas.filter((f) => f.r.enRacha);
  const proyectanVerde = filas.filter((f) => f.r.cumpleProyectado && !f.r.enRacha);
  const ceros = filas.filter((f) => f.r.horasSemana === 0);
  console.log(`\nresumen: ${enRacha.length} en racha · ${conQc.length} con QC · ` +
    `${proyectanVerde.length} proyectan verde al aprobar · ${ceros.length} con 0h en la semana`);
  if (ceros.length > 0) {
    console.log("con 0h (verificar que sea correcto, no un bug):");
    for (const { nombre, r } of ceros.slice(0, 5)) {
      const dias = r.dias.filter((d) => !d.esFuturo).map((d) => `${d.fecha.slice(5)}:${d.horas}${d.sinDatos ? "?" : ""}`).join(" ");
      console.log(`  ${nombre}: ${dias}`);
    }
  }
} catch (e) {
  if (e.code !== "ENOENT") console.log("(no se pudo leer el volcado:", e.message + ")");
}

process.exit(failed === 0 ? 0 : 1);


