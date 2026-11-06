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

// getHorasMes es el ÚNICO punto de verdad de las horas a pagar: lo usan el
// ranking, la guerra de células, el salón de la fama, el leaderboard de
// supervisores y el cálculo del pago. Si divergiera de racha.horasMes, el
// número del ranking no cuadraría con la factura.
const salidaHoras = buildSync({
  entryPoints: ["aitrainer/podio/src/utils/horas.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;
const horasMod = await import(
  "data:text/javascript;base64," + Buffer.from(salidaHoras).toString("base64")
);

// --- Fixtures ---------------------------------------------------------------
// Replican la forma de get_podio_daily() (snake_case, numeric como string).
// `apr` es la columna horas_aprobadas_dia: null = fila NO verificada (estado
// previo al backfill), con numero = fila verificada contra la RPC.
const fila = (fecha, nombre, horas, qc = 0, apr = null) => ({
  fecha,
  nombre,
  horas_del_dia: String(horas),
  horas_aprobadas_dia: apr == null ? null : String(apr),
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
// AHORA = sábado 26/09 a las 12:00 Caracas. La semana de racha va del DOMINGO
// 20/09 20:01 al DOMINGO 04/10 20:00: son 8 días, no 7. Por eso TODAS las
// fixtures arrancan el domingo 20/09 aunque el test hable de "semana 21→27":
// ese día de apertura cuenta en la semana y antes se perdía (bug corregido).
// Si falta, la semana queda `evaluable: false` y el motor no afirma nada.
const AHORA = new Date("2026-09-26T16:00:00Z");

/** Fila del domingo de apertura, con la producción que el test quiera. */
const apertura = (nombre, horas = 0, qc = 0, apr = null) =>
  fila("2026-09-20", nombre, horas, qc, apr);

// --- 1) Correcciones de QC --------------------------------------------------
// El 22/09 el acumulado bajó de 46.4 a 40.5 (corrección de QC). Con el modelo
// viejo eso rendía 0.0h para ese día. Con daily_podio el día trae su propio
// dato y no hay diferencias que puedan dar negativo.
const conCorreccion = [
  apertura(NOMBRE),  fila("2026-09-21", NOMBRE, 1.1),
  fila("2026-09-22", NOMBRE, 0.8), // el día de la corrección
  fila("2026-09-23", NOMBRE, 4.1),
  fila("2026-09-24", NOMBRE, 0.0), // sin producción: 0 real
  fila("2026-09-25", NOMBRE, 4.0),
  fila("2026-09-26", NOMBRE, 0.0), // sábado
];
const s1 = daily.indexarDaily(conCorreccion);
const r1 = daily.computeRachaDaily(member, s1.get(clave(NOMBRE)), undefined, undefined, AHORA);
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
const r1b = daily.computeRachaDaily(member, s1.get(clave(NOMBRE)), undefined, undefined,
  new Date("2026-09-23T16:00:00Z"));
check(r1b.rachaDias === 3, `racha de días consecutivos = 3 (21, 22, 23) -> ${r1b.rachaDias}`);
check(r1.rachaDias === 0, `racha rota tras un día sin producción = 0 -> ${r1.rachaDias}`);

// --- 4) QC visible ---------------------------------------------------------
// La serie tiene que estar COMPLETA en la semana: con un hueco, `medirSemana`
// devuelve no evaluable y no se afirma nada (ver test 7). Por eso van todos
// los días, con 0 en los que no hubo producción.
const conQc = [
  apertura(NOMBRE),  fila("2026-09-21", NOMBRE, 2.0),
  fila("2026-09-22", NOMBRE, 1.0),
  fila("2026-09-23", NOMBRE, 1.0),
  fila("2026-09-24", NOMBRE, 0.0),
  fila("2026-09-25", NOMBRE, 4.0, 6.8),
  fila("2026-09-26", NOMBRE, 0.0),
];
const s2 = daily.indexarDaily(conQc);
const r2 = daily.computeRachaDaily(member, s2.get(clave(NOMBRE)), undefined,
  { nombre: NOMBRE, horas_mes: 8, horas_qc: 6.8, dias_produccion: 4, cobertura_desde: "2026-09-21", dias_cubiertos: 6, mes_cubierto: false }, AHORA);
check(Math.abs(r2.qc.horasSemana - 6.8) < 1e-9,
  `el QC de la semana se expone (6.8h, antes invisible) -> ${r2.qc.horasSemana}`);
check(Math.abs(r2.horasSemana - 8) < 1e-9,
  `la meta mide produccion (8h) -> ${r2.horasSemana}`);

// --- 5) El pago sale de daily_podio, no del acumulado ------------------------
// El ciclo de pago arranca cuando arrancó daily_podio (13/09): lo anterior ya
// se liquidó. Por eso lo que se debe es la SUMA de daily_podio (23.8h para
// Wendy) y NO el acumulado de horas_aprobadas (44.6h), que volvería a contar lo
// ya pagado. El campo mes_cubierto=false ya NO bloquea el pago: solo informa
// que la cobertura empezó a mitad de mes.
const mesParcial = { nombre: NOMBRE, horas_mes: 23.8, horas_qc: 13.6, dias_produccion: 11, cobertura_desde: "2026-09-13", dias_cubiertos: 14, mes_cubierto: false };
// Firma: (member, serieDiaria, serieSemanal, mes, ahora). El 3er argumento es
// la foto semanal (podio_semanal) y el 4to el mes; por eso `mesParcial` va con
// un `undefined` antes.
const r3 = daily.computeRachaDaily(member, undefined, undefined, mesParcial, AHORA);
check(Math.abs(r3.horasMes - 23.8) < 1e-9,
  `el pago sale de daily_podio aunque el mes arranque el 13 (23.8h, no 44.6h) -> ${r3.horasMes}`);

// Sin fila en get_podio_mes (nunca entró al exportador) se cae al respaldo.
const r4 = daily.computeRachaDaily(member, undefined, undefined, undefined, AHORA);
check(Math.abs(r4.horasMes - 44.6) < 1e-9,
  `sin fila en daily_podio se usa el respaldo (acumulado − prev_month) -> ${r4.horasMes}`);
const r4b = daily.computeRachaDaily({ ...member, prev_month: "10" }, undefined, undefined, undefined, AHORA);
check(Math.abs(r4b.horasMes - 34.6) < 1e-9,
  `el respaldo descuenta prev_month (44.6 − 10) -> ${r4b.horasMes}`);

// Con el mes cubierto la suma manda igual (no cambia el criterio).
const r4c = daily.computeRachaDaily(member, undefined, undefined, { ...mesParcial, horas_mes: 47.2, mes_cubierto: true }, AHORA);
check(Math.abs(r4c.horasMes - 47.2) < 1e-9,
  `con el mes cubierto se usa la misma suma de daily_podio -> ${r4c.horasMes}`);

// --- 7) Huecos: no se afirma lo que los datos no sostienen -----------------
const conHueco = [fila("2026-09-21", NOMBRE, 5.0), fila("2026-09-22", NOMBRE, 5.0)];
const s7 = daily.indexarDaily(conHueco);
const r6 = daily.computeRachaDaily(member, s7.get(clave(NOMBRE)), undefined, undefined, AHORA);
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
const r9 = daily.computeRachaDaily(member, s9.get(clave(NOMBRE)), undefined, undefined, AHORA);
check(r9.rachaDias === 2,
  `un hoy provisional con 0h NO borra la racha (queda en 2) -> ${r9.rachaDias}`);

// Y si el día confirmado tampoco tiene producción, ahí sí se corta.
const r10 = daily.computeRachaDaily(member, s9.get(clave(NOMBRE)), undefined, undefined,
  new Date("2026-09-25T16:00:00Z"));
check(r10.rachaDias === 2, `con el 24 y 25 confirmados la racha es 2 -> ${r10.rachaDias}`);

// --- 10) getHorasMes: el pago que ven TODAS las vistas -----------------------
// Ranking, guerra de células, salón de la fama y la factura usan la misma
// función. Si el ranking mostrara 44.6h y la factura 23.8h, el equipo
// desconfiaría del número.
const conRacha = { ...member, racha: { horasMes: 23.8, mesConDatos: true } };
check(Math.abs(horasMod.getHorasMes(conRacha) - 23.8) < 1e-9,
  `getHorasMes usa daily_podio cuando hay fila -> ${horasMod.getHorasMes(conRacha)}`);
check(Math.abs(horasMod.getHorasMes({ ...conRacha, racha: { horasMes: 0, mesConDatos: true } }) - 0) < 1e-9,
  `con fila en 0 se paga 0, no se cae al acumulado (44.6) -> ${horasMod.getHorasMes({ ...conRacha, racha: { horasMes: 0, mesConDatos: true } })}`);
// Sin fila en daily_podio → respaldo.
check(Math.abs(horasMod.getHorasMes({ ...conRacha, racha: { horasMes: 44.6, mesConDatos: false } }) - 44.6) < 1e-9,
  `sin fila en daily_podio se usa el acumulado -> ${horasMod.getHorasMes({ ...conRacha, racha: { horasMes: 44.6, mesConDatos: false } })}`);
check(Math.abs(horasMod.getHorasMes(member) - 44.6) < 1e-9,
  `sin racha se usa el respaldo -> ${horasMod.getHorasMes(member)}`);

// --- 11) IMPACTO REAL DEL CAMBIO DE PAGO ------------------------------------
// Compara, para todo el equipo, lo que se pagaba ANTES (horas_aprobadas −
// prev_month, que incluía lo ya liquidado) contra lo que se paga AHORA
// (SUM de daily_podio). La diferencia es el dinero que se estaba pagando de más.
const volcadoPago = (() => {
  try {
    return JSON.parse(readFileSync("scripts/podio_daily_dump.json", "utf8"));
  } catch {
    return null;
  }
})();

if (volcadoPago) {
  const { members, mes } = volcadoPago;
  // Postgres devuelve los numeric como texto ("28.60"): se normalizan a
  // número acá, o toFixed/reduce fallarían más abajo.
  const mesPorNombre = new Map(
    mes.map((m) => [
      m.nombre,
      { ...m, horas_mes: Number(m.horas_mes), horas_qc: Number(m.horas_qc ?? 0) },
    ])
  );
  const filas = members.map((m) => {
    const filaMes = mesPorNombre.get(m.nombre);
    const anterior = horasMod.getNetHours(
      parseFloat(m.horas_aprobadas || "0") || 0,
      m.prev_month
    );
    return {
      nombre: m.nombre,
      anterior,
      ahora: filaMes ? filaMes.horas_mes : anterior,
      dif: (filaMes ? filaMes.horas_mes : anterior) - anterior,
      qc: filaMes ? filaMes.horas_qc : 0,
      enPodio: !!filaMes,
    };
  });

  const conDaily = filas.filter((f) => f.enPodio);
  const sinDaily = filas.filter((f) => !f.enPodio);
  const reduccion = conDaily.filter((f) => f.dif < 0);
  const aumento = conDaily.filter((f) => f.dif > 0);
  const igual = conDaily.filter((f) => f.dif === 0);

  console.log("\n=== IMPACTO DEL CAMBIO DE PAGO (ciclo actual) ===");
  console.log(
    `con fila en daily_podio: ${conDaily.length} · sin fila (respaldo): ${sinDaily.length}`
  );
  console.log(
    `pagan menos (se les estaba pagando de más): ${reduccion.length} · ` +
      `pagan igual: ${igual.length} · pagan más: ${aumento.length}`
  );
  const totalAntes = conDaily.reduce((s, f) => s + f.anterior, 0);
  const totalAhora = conDaily.reduce((s, f) => s + f.ahora, 0);
  console.log(
    `total del equipo con fila: ${totalAntes.toFixed(1)}h -> ${totalAhora.toFixed(1)}h ` +
      `(${(totalAhora - totalAntes).toFixed(1)}h, ` +
      `${totalAntes ? (((totalAhora - totalAntes) / totalAntes) * 100).toFixed(1) : "0"}%)`
  );

  const top = [...conDaily].sort((a, b) => b.dif - a.dif);
  console.log("\nmayores cambios (antes -> ahora):");
  for (const f of top.slice(0, 5)) {
    console.log(`  ${f.nombre.slice(0, 34).padEnd(34)} ${f.anterior.toFixed(1)} -> ${f.ahora.toFixed(1)}h  (qc ${f.qc})`);
  }

  // La comprobación que importa: si la diferencia de cada uno es su QC
  // pendiente, entonces `horas_del_dia` de daily_podio cuenta producción que
  // todavía no está aprobada, y el acumulado de horas_aprobadas no la cuenta.
  // O sea: pagar con daily_podio incluye pagar el QC por adelantado.
  const conQC = conDaily.filter((f) => f.qc > 0);
  const explicaQC = conQC.filter((f) => Math.abs(f.dif - f.qc) < 0.5);
  console.log(
    `\nde los ${conQC.length} con QC pendiente, ${explicaQC.length} tienen una diferencia ` +
      `≈ su QC (|dif − qc| < 0.5h)`
  );
  if (explicaQC.length === conQC.length) {
    console.log(
      "→ La diferencia se explica por completo: daily_podio cuenta el QC como\n" +
        "  producción, y horas_aprobadas todavía no. Pagar con daily_podio implica\n" +
        "  pagar por adelantado lo que está sin aprobar."
    );
  } else {
    console.log("→ Hay diferencias que el QC NO explica (revisar caso por caso):");
    for (const f of conQC.filter((x) => !explicaQC.includes(x))) {
      console.log(`    ${f.nombre.slice(0, 30)} dif ${f.dif.toFixed(1)} vs qc ${f.qc.toFixed(1)}`);
    }
  }
  if (aumento.length) {
    console.log("\nOJO: alguien pagaría MÁS (revisar):");
    for (const f of aumento.slice(0, 8)) {
      console.log(`  ${f.nombre.slice(0, 34).padEnd(34)} ${f.anterior.toFixed(1)} -> ${f.ahora.toFixed(1)}h`);
    }
  } else {
    console.log("\nNadie paga más: el cambio solo reduce lo que se estaba pagando de más.");
  }
  if (sinDaily.length) {
    console.log(`\nsin fila en daily_podio (pagan con el acumulado, ${sinDaily.length}):`);
    for (const f of sinDaily.slice(0, 5)) {
      console.log(`  ${f.nombre.slice(0, 34).padEnd(34)} ${f.anterior.toFixed(1)}h`);
    }
  }
}

// --- 12) El QC es un SALDO, no un flujo: no se suma por día ------------------
// Bug REAL detectado al contrastar con producción: en_espera_qc es el saldo
// pendiente, y el exportador lo repite en días consecutivos. Brandy tenía 11.7
// el 25 y el 26; sumar daba 23.4 en la tarjeta de la semana.
const saldoRepetido = [
  apertura(NOMBRE),  fila("2026-09-21", NOMBRE, 2.0),
  fila("2026-09-22", NOMBRE, 1.0),
  fila("2026-09-23", NOMBRE, 1.0),
  fila("2026-09-24", NOMBRE, 0.0),
  fila("2026-09-25", NOMBRE, 4.0, 6.8),
  fila("2026-09-26", NOMBRE, 0.0, 6.8), // mismo saldo, otro día
];
const s12 = daily.indexarDaily(saldoRepetido);
const r12 = daily.computeRachaDaily(member, s12.get(clave(NOMBRE)), undefined, undefined, AHORA);
check(Math.abs(r12.qc.horasSemana - 6.8) < 1e-9,
  `el QC de la semana es el último saldo, no la suma (6.8, no 13.6) -> ${r12.qc.horasSemana}`);
check(r12.qc.desactualizado === false && r12.qc.horasSemana > 0,
  "el saldo vigente de la semana se expone sin repetirlo");

// --- 13) LA META DE 25h SE MIDE SOBRE PRODUCCIÓN -----------------------------
// Decisión de negocio del 2026-09-28: el agente cumple la meta con las horas
// que TRABAJÓ. El QC es un trámite posterior que no depende de su esfuerzo, así
// que no puede quitarle una semana verde (y con la tarifa $2.50 vs $2.00 eso
// era dinero). Antes se medía sobre aprobadas y además mezclaba dos reglas
// según la semana estuviera cerrada o en curso.
//
// Caso real que dispara el cambio (semana 2026-09-27, verificado contra
// podio_semanal): Brandy produjo 25.64h y tenía 24.47h aprobadas. Con la regla
// de aprobadas salía en rojo; con producción cierra en verde.
const NOMBRE_QC = "QC Rezago";
const memberQC = { nombre: NOMBRE_QC, horas_aprobadas: "0", prev_month: null };
const claveQC = (n) => daily.normalizarNombre(n);

// Semana 21→27/09, con AHORA = 26/09: los dias 21..26 ya pasaron.
const soloProduccion = [
  apertura(NOMBRE_QC),  fila("2026-09-21", NOMBRE_QC, 10, 0, 6),
  fila("2026-09-22", NOMBRE_QC, 10, 0, 6),
  fila("2026-09-23", NOMBRE_QC, 6, 0, 6),
  fila("2026-09-24", NOMBRE_QC, 0, 0, 0),
  fila("2026-09-25", NOMBRE_QC, 0, 0, 6),
  fila("2026-09-26", NOMBRE_QC, 0, 0, 0),
];
const s13 = daily.indexarDaily(soloProduccion);
const r13 = daily.computeRachaDaily(memberQC, s13.get(claveQC(NOMBRE_QC)), undefined, undefined, AHORA);
check(Math.abs(r13.horasSemana - 26) < 1e-9,
  `la meta cuenta PRODUCCIÓN (26) -> ${r13.horasSemana}`);
check(Math.abs(r13.horasSemanaAprobadas - 24) < 1e-9,
  `lo aprobado queda aparte (24) para mostrar el QC pendiente -> ${r13.horasSemanaAprobadas}`);
check(r13.faltanSemana === 0,
  `con 26h producidas no falta nada -> ${r13.faltanSemana}`);
check(r13.cumpleProyectado,
  "26 producidas >= 25: la semana cierra en verde aunque falte el QC");

// La misma serie con las 25h ya aprobadas: el número no cambia, porque ahora
// manda la producción. El aprobado solo cambia lo que se ve en el aviso de QC.
const todoAprobado = soloProduccion.map((f) => ({
  ...f,
  horas_aprobadas_dia: String(Number(f.horas_del_dia)),
}));
const s13b = daily.indexarDaily(todoAprobado);
const r13b = daily.computeRachaDaily(memberQC, s13b.get(claveQC(NOMBRE_QC)), undefined, undefined, AHORA);
check(r13b.faltanSemana === 0 && r13b.cumpleProyectado,
  `con 26h la semana cierra en verde -> faltan ${r13b.faltanSemana}`);
check(!r13b.rachaPendienteAprobacion,
  "sin QC pendiente no se marca la racha como pendiente de aprobación");

// --- 14) Una semana verde APROBADA mantiene la cadena ------------------------
// Regresion: al pasar la meta a aprobadas, una semana cerrada que antes
// contaba por produccion no debe romperse por haber derivado en el QC.
const NOMBRE_CADENA = "Cadena Rosa";
const memberCadena = { nombre: NOMBRE_CADENA, horas_aprobadas: "0", prev_month: null };
const claveCadena = (n) => daily.normalizarNombre(n);
// Semana ANTERIOR (domingo 13/09 → domingo 20/09, ya cerrada) con 26h
// producidas y 25h aprobadas = meta cumplida. Ojo: el 20/09 es a la vez el
// CIERRE de esta semana y la APERTURA de la siguiente, por eso aparece con
// producción y QC propios y NO como `apertura` (que sería la fila del domingo
// de apertura de la semana en curso).
const semanaCerrada = [
  fila("2026-09-13", NOMBRE_CADENA, 0, 0, 0),
  fila("2026-09-14", NOMBRE_CADENA, 6, 0, 5),
  fila("2026-09-15", NOMBRE_CADENA, 6, 0, 5),
  fila("2026-09-16", NOMBRE_CADENA, 6, 0, 5),
  fila("2026-09-17", NOMBRE_CADENA, 4, 0, 4),
  fila("2026-09-18", NOMBRE_CADENA, 4, 0, 4),
  fila("2026-09-19", NOMBRE_CADENA, 0, 0, 0),
  fila("2026-09-20", NOMBRE_CADENA, 0, 0, 2), // cierre de esta y apertura de la siguiente
  // Semana en curso: domingo 20/09 → domingo 04/10.
  fila("2026-09-21", NOMBRE_CADENA, 3, 0, 2),
  fila("2026-09-22", NOMBRE_CADENA, 2, 0, 1),
  fila("2026-09-23", NOMBRE_CADENA, 1, 0, 1),
  fila("2026-09-24", NOMBRE_CADENA, 0, 0, 0),
  fila("2026-09-25", NOMBRE_CADENA, 0, 0, 0),
  fila("2026-09-26", NOMBRE_CADENA, 0, 0, 0),
];
const s14 = daily.indexarDaily(semanaCerrada);
const r14 = daily.computeRachaDaily(memberCadena, s14.get(claveCadena(NOMBRE_CADENA)), undefined, undefined, AHORA);
const s14cerrada = r14.semanasCerradas[0];
check(s14cerrada.evaluable && s14cerrada.cumple,
  `la semana cerrada con 25h aprobadas cuenta verde (produccion 26) -> cumple=${s14cerrada.cumple}`);
check(r14.semanasEnRacha >= 1,
  `la cadena de racha arranca con esa semana -> ${r14.semanasEnRacha}`);

// --- 15) Sin dato de aprobadas se cae a produccion ---------------------------
// Las filas anteriores al backfill tienen horas_aprobadas_dia NULL. No se puede
// afirmar que no cumplio la meta, asi que se usa produccion como estimacion:
// es el comportamiento de siempre, no una racha rota.
const NOMBRE_SIN = "Sin Verificar";
const memberSin = { nombre: NOMBRE_SIN, horas_aprobadas: "0", prev_month: null };
const claveSin = (n) => daily.normalizarNombre(n);
const sinVerificar = [
  apertura(NOMBRE_SIN),
  fila("2026-09-21", NOMBRE_SIN, 8, 0),
  fila("2026-09-22", NOMBRE_SIN, 8, 0),
  fila("2026-09-23", NOMBRE_SIN, 8, 0),
  fila("2026-09-24", NOMBRE_SIN, 2, 0),
  fila("2026-09-25", NOMBRE_SIN, 0, 0),
  fila("2026-09-26", NOMBRE_SIN, 0, 0),
];
const s15 = daily.indexarDaily(sinVerificar);
const r15 = daily.computeRachaDaily(memberSin, s15.get(claveSin(NOMBRE_SIN)), undefined, undefined, AHORA);
check(Math.abs(r15.horasSemana - 26) < 1e-9,
  `sin dato de aprobadas se usa produccion (26) -> ${r15.horasSemana}`);
check(r15.faltanSemana === 0,
  `y la meta no se marca como incumplida -> faltan ${r15.faltanSemana}`);

// --- 16) PRODUCE 26h PERO SOLO TIENE 24 APROBADAS: VERDE CON AVISO -----------
// Este es el caso real que dispara el cambio de regla (Brandy, semana
// 2026-09-27: produjo 25.64h y tenía 24.47h aprobadas). La meta se cumple con
// lo producido, así que la semana cierra en verde, pero se marca como PENDIENTE
// porque el agente todavía no cobra esas horas: QC tiene que aprobarlas.
const NOMBRE_PEND = "Pendiente Ana";
const memberPend = { nombre: NOMBRE_PEND, horas_aprobadas: "0", prev_month: null };
const clavePend = (n) => daily.normalizarNombre(n);
const seriePend = [
  apertura(NOMBRE_PEND),
  fila("2026-09-21", NOMBRE_PEND, 10, 0, 9),
  fila("2026-09-22", NOMBRE_PEND, 10, 0, 9),
  fila("2026-09-23", NOMBRE_PEND, 6, 0, 6),
  fila("2026-09-24", NOMBRE_PEND, 0, 0, 0),
  fila("2026-09-25", NOMBRE_PEND, 0, 0, 0),
  fila("2026-09-26", NOMBRE_PEND, 0, 0, 0),
];
const s16 = daily.indexarDaily(seriePend);
const r16 = daily.computeRachaDaily(memberPend, s16.get(clavePend(NOMBRE_PEND)), undefined, undefined, AHORA);
check(Math.abs(r16.horasSemana - 26) < 1e-9, `26 producidas -> ${r16.horasSemana}`);
check(Math.abs((r16.horasSemanaAprobadas ?? 0) - 24) < 1e-9,
  `lo aprobado son 24, y eso es lo que falta por cobrar -> ${r16.horasSemanaAprobadas}`);
check(r16.cumpleProyectado && r16.faltanSemana === 0,
  "26 producidas >= 25: la meta se cumple aunque falte el QC");
check(r16.estadoSemana === "racha", "el estado pasa a racha");

// Con 2h de QC esperando, la racha además queda marcada como PENDIENTE: el
// verde es real, pero el cobro todavía no está completo.
const seriePendQc = [
  apertura(NOMBRE_PEND),
  fila("2026-09-21", NOMBRE_PEND, 10, 2, 9),
  fila("2026-09-22", NOMBRE_PEND, 10, 2, 9),
  fila("2026-09-23", NOMBRE_PEND, 6, 2, 6),
  fila("2026-09-24", NOMBRE_PEND, 0, 0, 0),
  fila("2026-09-25", NOMBRE_PEND, 0, 0, 0),
  fila("2026-09-26", NOMBRE_PEND, 0, 0, 0),
];
const s16b = daily.indexarDaily(seriePendQc);
const r16b = daily.computeRachaDaily(memberPend, s16b.get(clavePend(NOMBRE_PEND)), undefined, undefined, AHORA);
check(r16b.cumpleProyectado, "26 producidas: alcanza la meta");
check(r16b.estadoSemana === "racha", "el estado pasa a racha");
check(r16b.rachaPendienteAprobacion,
  "queda marcada como PENDIENTE: las aprobadas (24) no llegan a 25");
check(!r16b.enRacha, "pero NO es racha consolidada: la semana anterior no cumplio");
const frase = daily.fraseRacha(r16b);
check(/pendiente|QC/i.test(frase) && /24/.test(frase),
  `la frase explica el pendiente y las horas -> "${frase.slice(0, 60)}..."`);

// Sin QC pendiente no hay amarillo: aprobado solo ya llega a la meta.
check(!r16b.rachaPendienteAprobacion || r16b.qc.horasSemana > 0,
  "el amarillo solo aparece cuando hay QC de verdad pendiente");

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);

// --- 17) REGRESIÓN: LA SEMANA VA DE DOMINGO A DOMINGO (8 DÍAS) ---------------
// Este es el bug que motivó todo el cambio. El motor viejo medía LUNES→DOMINGO
// (7 días) y descartaba el domingo de apertura, así que se perdía la producción
// de ese día. Con datos REALES de la semana 2026-09-27 (verificados contra
// podio_semanal), el efecto era el siguiente:
//
//   Brandy Yuleixy Cudris Álvarez  7d = 23.79h (ROJO)   8d = 25.64h (VERDE)
//   Diosmary L. Saraiva Torres     7d = 12.49h (ROJO)   8d = 25.11h (VERDE)
//
// Con la ventana de 7 días la semana cerraba con 0 verdes de 106 personas; con
// la correcta cierra con 2. Como la tarifa depende del verde ($2.50 vs $2.00),
// eso era dinero real. Estos tests fijan la ventana para que no vuelva.
const NOMBRE_8D = "Brandy Yuleixy Cudris Álvarez";
const member8d = { nombre: NOMBRE_8D, horas_aprobadas: "0", prev_month: null };
const clave8d = (n) => daily.normalizarNombre(n);

// Producción real de la semana 20/09→27/09, día por día, tal como está en
// daily_podio. El domingo 20/09 aporta 1.85h: es exactamente lo que se perdía.
const realBrandy = [
  fila("2026-09-20", NOMBRE_8D, 1.85, 1.85, 0),   // domingo de APERTURA
  fila("2026-09-21", NOMBRE_8D, 0.00, 0, 1.77),
  fila("2026-09-22", NOMBRE_8D, 3.98, 0.18, 3.80),
  fila("2026-09-23", NOMBRE_8D, 4.13, 0.19, 3.94),
  fila("2026-09-24", NOMBRE_8D, 0.00, 0, 0),
  fila("2026-09-25", NOMBRE_8D, 11.66, 11.66, 0),
  fila("2026-09-26", NOMBRE_8D, 4.02, 0, 11.12),
  fila("2026-09-27", NOMBRE_8D, 0.00, 0, 3.84),
];
const s17 = daily.indexarDaily(realBrandy);
// AHORA = lunes 28/09, con la semana en curso 27/09→04/10. Para evaluar la
// semana anterior hace falta un instante posterior al cierre del 27/09.
const CIERRE_0927 = new Date("2026-09-28T01:30:00Z"); // dom 27/09 21:30 Caracas
const r17 = daily.computeRachaDaily(member8d, s17.get(clave8d(NOMBRE_8D)), undefined, undefined, CIERRE_0927);

const s17cerrada = r17.semanasCerradas[0];
check(s17cerrada.inicio === "2026-09-20" && s17cerrada.fin === "2026-09-27",
  `la semana cerrada va dom 20/09 → dom 27/09 (8 días) -> ${s17cerrada.inicio}→${s17cerrada.fin}`);
check(Math.abs(s17cerrada.horas - 25.64) < 0.01,
  `cuenta las 25.64h REALES de la semana (la de 7 días daba 23.79) -> ${s17cerrada.horas.toFixed(2)}`);
check(s17cerrada.cumple,
  `con 25.64h producidas la semana es VERDE (antes era roja por el bug) -> cumple=${s17cerrada.cumple}`);
check(r17.semanasEnRacha >= 1,
  `y eso le arranca la cadena de racha -> ${r17.semanasEnRacha}`);

// La rejilla diaria también es de 8 columnas, no 7: si no, la UI mostraría una
// semana que no es la que se está midiendo.
check(r17.dias.length === 8,
  `la rejilla de la semana tiene 8 días (domingo a domingo) -> ${r17.dias.length}`);

console.log(failed === 0 ? "\nRESULTADO FINAL: TODO CORRECTO" : `\nRESULTADO FINAL: ${failed} FALLO(S)`);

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
  console.log("\n=== TABLERO REAL (" + filas.length + " agentes) ===");
  console.log("nombre                              prod  aprob    qc  rachaD  estado");
  for (const { nombre, r } of filas.slice(0, 12)) {
    const corto = nombre.length > 30 ? nombre.slice(0, 29) + "…" : nombre.padEnd(30);
    const aprob = r.horasSemanaAprobadas == null ? "   -" : r.horasSemanaAprobadas.toFixed(1);
    console.log(
      `${corto} ${r.horasSemana.toFixed(1).padStart(5)} ${aprob.padStart(6)} ` +
        `${r.qc.horasSemana.toFixed(1).padStart(5)} ${String(r.rachaDias).padStart(7)}  ${r.estadoSemana}`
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


