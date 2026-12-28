/**
 * Prueba la lógica de aitrainer/podio/src/utils/rachaDaily.ts.
 *
 * REESCRITO el 2026-12-28: la versión anterior había quedado desfasada de la
 * firma de computeRachaDaily (pasaba la fecha como `mes`) y fijaba la ventana
 * equivocada de 8 días dom→dom que duplicaba la jornada del domingo de
 * cierre (bug Karegly: la suma de "Rachas pasadas" no cuadraba con el mes).
 *
 * Modelo canónico que fijan estos tests:
 *   - Semana = 7 filas diarias LUN→DOM (instantes dom 20:01 → dom 20:00).
 *     Cada fila de daily_podio YA es una jornada completa; sumar 8 filas
 *     dom→dom cuenta dos veces la jornada del sábado 20:01 → domingo 20:00.
 *   - La meta de 25h se mide sobre horas APROBADAS, igual que el pago.
 *   - Las semanas se calculan desde las filas diarias (fuente única, la
 *     misma del total del mes); podio_semanal solo respalda semanas fuera
 *     de la ventana diaria y solo si viene en ventana lun→dom (inicio lunes,
 *     7 días registrados).
 *   - INVARIANTE: los recortes del mes (semanas lun→dom ∩ mes calendario)
 *     particionan el mes ⇒ su suma es el total del mes a hoy.
 *
 * Ejecutar:  node scripts/_test_racha_daily.mjs   (requiere esbuild)
 */
import { buildSync } from "esbuild";
import { readFileSync } from "fs";

// Se empaquetan los módulos con esbuild para resolver sus imports relativos
// (./racha, ../types) y se cargan como data: URL.
const cargar = (entry) =>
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

const daily = await cargar("aitrainer/podio/src/utils/rachaDaily.ts");
const rachaMod = await cargar("aitrainer/podio/src/utils/racha.ts");
const horasMod = await cargar("aitrainer/podio/src/utils/horas.ts");

// --- Fixtures ---------------------------------------------------------------
// Replican la forma de get_podio_daily() (snake_case, numeric como string).
// `apr` es horas_aprobadas_dia: null = fila NO verificada (sin desglose).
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

// Firma vigente: computeRachaDaily(member, serie, semanal, mes, horasRechazadas, calidad, ahora)
const calc = (m, serie, semanal, mes, ahora) =>
  daily.computeRachaDaily(m, serie, semanal, mes, 0, null, ahora);

let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}`);
  if (!ok) failed++;
};
const cerca = (a, b, tol = 1e-6) => Math.abs(a - b) < tol;

// Sábado 2026-09-26 12:00 Caracas. Semana en curso: lun 21/09 → dom 27/09.
const AHORA = new Date("2026-09-26T16:00:00Z");

// --- 0) Utilidades de ventana ----------------------------------------------
{
  const v = rachaMod.ventanaSemana(new Date("2026-09-26T16:00:00Z"));
  check(v.inicio === "2026-09-20" && v.fin === "2026-09-27",
    `ventana (instantes) dom 20/09 → dom 27/09 -> ${v.inicio}→${v.fin}`);
  check(v.desdeFilas === "2026-09-21" && v.hastaFilas === "2026-09-27",
    `filas de la semana lun 21/09 → dom 27/09 (7 filas) -> ${v.desdeFilas}→${v.hastaFilas}`);
  check(rachaMod.domingoCierreDe("2026-12-21") === "2026-12-27" &&
        rachaMod.domingoCierreDe("2026-12-27") === "2026-12-27" &&
        rachaMod.lunesDeCierre("2026-12-27") === "2026-12-21",
    "domingoCierreDe/lunesDeCierre: lun 21/12 y dom 27/12 cierran la misma semana");
}

// --- 1) Correcciones de QC y desfase de snapshot ---------------------------
{
  const filas = [
    fila("2026-09-21", NOMBRE, 1.1),
    fila("2026-09-22", NOMBRE, 0.8), // día de la corrección (antes: delta negativo → 0)
    fila("2026-09-23", NOMBRE, 4.1),
    fila("2026-09-24", NOMBRE, 0.0),
    fila("2026-09-25", NOMBRE, 4.0),
    fila("2026-09-26", NOMBRE, 0.0),
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(member, s.get(clave(NOMBRE)), undefined, undefined, AHORA);
  const dia22 = r.dias.find((d) => d.fecha === "2026-09-22");
  check(!!dia22 && cerca(dia22.horas, 0.8),
    `el día de la corrección conserva sus 0.8h -> ${dia22?.horas}`);
  check(r.dias.every((d) => d.horas >= 0), "ningún día queda en negativo");
  check(cerca(r.horasSemana, 10.0),
    `la semana suma solo los días transcurridos (10.0h) -> ${r.horasSemana}`);
  check(r.horasHoy === 0, `el hoy sin producción vale 0 -> ${r.horasHoy}`);
  check(r.dias.length === 7 && r.dias[0].fecha === "2026-09-21" && r.dias[6].fecha === "2026-09-27",
    `la rejilla es lun→dom (7 días), sin el domingo de apertura -> ${r.dias.map((d) => d.fecha).join(",")}`);

  const rB = calc(member, s.get(clave(NOMBRE)), undefined, undefined, new Date("2026-09-23T16:00:00Z"));
  check(rB.rachaDias === 3, `racha de días consecutivos al 23/09 = 3 -> ${rB.rachaDias}`);
  check(r.rachaDias === 0, `racha rota tras días sin producción = 0 -> ${r.rachaDias}`);
}

// --- 2) Residual sin aprobar visible (sin desglose verificado) -------------
{
  const filas = [
    fila("2026-09-21", NOMBRE, 2.0),
    fila("2026-09-22", NOMBRE, 1.0),
    fila("2026-09-23", NOMBRE, 1.0),
    fila("2026-09-24", NOMBRE, 0.0),
    fila("2026-09-25", NOMBRE, 4.0, 6.8), // qc_efectivo (saldo) mayor que lo producido hoy
    fila("2026-09-26", NOMBRE, 0.0),
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(member, s.get(clave(NOMBRE)), undefined, undefined, AHORA);
  // Sin apr verificado: aprobadas del 25 = max(0, 4 − 6.8) = 0 ⇒ semana 4h;
  // residual = producidas (8) − aprobadas (4) = 4. NO se suma el saldo por día.
  check(cerca(r.qc.horasSemana, 4),
    `el residual sin aprobar es producidas−aprobadas (4, no el saldo 6.8) -> ${r.qc.horasSemana}`);
  check(cerca(r.horasSemana, 4),
    `sin dato verificado, aprobadas se deriva producción−QC (4h) -> ${r.horasSemana}`);
}

// --- 3) El pago sale de daily_podio, no del acumulado ----------------------
{
  const mesParcial = { nombre: NOMBRE, horas_mes: 23.8, horas_qc: 13.6, dias_produccion: 11, cobertura_desde: "2026-09-13", dias_cubiertos: 14, mes_cubierto: false };
  const r3 = calc(member, undefined, undefined, mesParcial, AHORA);
  check(cerca(r3.horasMes, 23.8),
    `horasMes sale de get_podio_mes (23.8, no el acumulado 44.6) -> ${r3.horasMes}`);
  const r4 = calc(member, undefined, undefined, undefined, AHORA);
  check(cerca(r4.horasMes, 44.6),
    `sin fila de mes se usa el respaldo acumulado -> ${r4.horasMes}`);
  const r4b = calc({ ...member, prev_month: "10" }, undefined, undefined, undefined, AHORA);
  check(cerca(r4b.horasMes, 34.6),
    `el respaldo descuenta prev_month (44.6 − 10) -> ${r4b.horasMes}`);
}

// --- 4) Huecos: sinDatos en rejilla y semanas no evaluables ----------------
{
  const filas = [fila("2026-09-21", NOMBRE, 5.0), fila("2026-09-22", NOMBRE, 5.0)];
  const s = daily.indexarDaily(filas);
  const r = calc(member, s.get(clave(NOMBRE)), undefined, undefined, AHORA);
  check(r.dias.find((d) => d.fecha === "2026-09-24")?.sinDatos === true,
    "un día sin fila se marca sinDatos, no como 0 de producción");
  check(r.semanasCerradas.every((w) => !w.evaluable || w.horas > 0),
    "ninguna semana cerrada se marca en 0 por falta de datos");
  check(r.semanasCerradas[0].evaluable === false,
    `la semana anterior al inicio de la serie no es evaluable -> ${r.semanasCerradas[0].evaluable}`);
}

// --- 5) El día provisional no rompe la racha diaria ------------------------
{
  const filas = [
    { ...fila("2026-09-24", NOMBRE, 5.0), es_provisional: false },
    { ...fila("2026-09-25", NOMBRE, 4.0), es_provisional: false },
    { ...fila("2026-09-26", NOMBRE, 0.0), es_provisional: true },
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(member, s.get(clave(NOMBRE)), undefined, undefined, AHORA);
  check(r.rachaDias === 2,
    `un hoy provisional con 0h NO borra la racha (queda en 2) -> ${r.rachaDias}`);
}

// --- 6) getHorasMes: el pago que ven TODAS las vistas ----------------------
{
  const conRacha = { ...member, tier: 1, racha: { horasMes: 23.8, horasMesAprobadas: 23.8, mesConDatos: true } };
  check(cerca(horasMod.getHorasMes(conRacha), 23.8),
    `getHorasMes usa las aprobadas del mes de get_podio_mes -> ${horasMod.getHorasMes(conRacha)}`);
  const enCero = { ...member, tier: 1, racha: { horasMes: 0, horasMesAprobadas: 0, mesConDatos: true } };
  check(cerca(horasMod.getHorasMes(enCero), 0),
    `con fila en 0 se paga 0, no se cae al acumulado -> ${horasMod.getHorasMes(enCero)}`);
  const sinFila = { ...member, tier: 1, racha: { horasMes: 44.6, mesConDatos: false } };
  check(cerca(horasMod.getHorasMes(sinFila), 44.6),
    `sin fila en el mes se usa el acumulado -> ${horasMod.getHorasMes(sinFila)}`);
  check(cerca(horasMod.getHorasMes({ ...member, tier: 1 }), 44.6),
    `sin racha se usa el respaldo -> ${horasMod.getHorasMes({ ...member, tier: 1 })}`);
}

// --- 7) El saldo de QC repetido no se suma como producción -----------------
{
  const filas = [
    fila("2026-09-21", NOMBRE, 2.0),
    fila("2026-09-22", NOMBRE, 1.0),
    fila("2026-09-23", NOMBRE, 1.0),
    fila("2026-09-24", NOMBRE, 0.0),
    fila("2026-09-25", NOMBRE, 4.0, 6.8),
    fila("2026-09-26", NOMBRE, 0.0, 6.8), // mismo saldo, otro día
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(member, s.get(clave(NOMBRE)), undefined, undefined, AHORA);
  check(cerca(r.horasSemana, 4),
    `el saldo repetido no infla lo aprobado (semana = 4h) -> ${r.horasSemana}`);
  check(cerca(r.qc.horasSemana, 4),
    `el residual es producidas−aprobadas (4, no 13.6 de sumar saldos) -> ${r.qc.horasSemana}`);
  check(r.qc.desactualizado === false, "el reporte de QC de hoy no está desactualizado");
}

// --- 8) La meta de 25h se mide sobre APROBADAS -----------------------------
{
  const N8 = "Pendiente Ana";
  const m8 = { nombre: N8, horas_aprobadas: "0", prev_month: null };
  // 26h producidas (lun→sáb) pero solo 24h aprobadas.
  const filas = [
    fila("2026-09-21", N8, 10, 0, 6),
    fila("2026-09-22", N8, 10, 0, 6),
    fila("2026-09-23", N8, 6, 0, 6),
    fila("2026-09-24", N8, 0, 0, 0),
    fila("2026-09-25", N8, 0, 0, 6),
    fila("2026-09-26", N8, 0, 0, 0),
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(m8, s.get(clave(N8)), undefined, undefined, AHORA);
  check(cerca(r.horasSemana, 24),
    `la semana vale lo APROBADO (24), no lo producido (26) -> ${r.horasSemana}`);
  check(cerca(r.faltanSemana, 1), `faltan 1h aprobada -> ${r.faltanSemana}`);
  check(cerca(r.qc.horasSemana, 2),
    `residual sin aprobar = 2h -> ${r.qc.horasSemana}`);
  check(r.cumpleProyectado && r.rachaPendienteAprobacion,
    "con el residual aprobado cerraría en verde (proyectado, no consolidado)");
  check(r.estadoSemana === "racha", "el estado refleja el verde proyectado");
  const frase = daily.fraseRacha(r);
  check(/sin aprobar/.test(frase) && /24/.test(frase),
    `la frase explica el pendiente con humildad de etiqueta -> "${frase}"`);

  // Con todo aprobado (26h): verde consolidado, sin pendiente.
  const todo = filas.map((f) => ({ ...f, horas_aprobadas_dia: f.horas_del_dia }));
  const s2 = daily.indexarDaily(todo);
  const r2 = calc(m8, s2.get(clave(N8)), undefined, undefined, AHORA);
  check(cerca(r2.horasSemana, 26) && r2.faltanSemana === 0 && !r2.cumpleProyectado && !r2.rachaPendienteAprobacion,
    `con 26h aprobadas la semana está cumplida sin residual -> ${r2.horasSemana}`);
}

// --- 9) Una semana verde aprobada mantiene la cadena -----------------------
{
  const N9 = "Cadena Rosa";
  const m9 = { nombre: N9, horas_aprobadas: "0", prev_month: null };
  const filas = [
    fila("2026-09-14", N9, 6, 0, 5),
    fila("2026-09-15", N9, 6, 0, 5),
    fila("2026-09-16", N9, 6, 0, 5),
    fila("2026-09-17", N9, 4, 0, 4),
    fila("2026-09-18", N9, 4, 0, 4),
    fila("2026-09-19", N9, 0, 0, 0),
    fila("2026-09-20", N9, 0, 0, 2), // domingo: CIERRA la semana anterior (no abre la nueva)
    fila("2026-09-21", N9, 3, 0, 2),
    fila("2026-09-22", N9, 2, 0, 1),
    fila("2026-09-23", N9, 1, 0, 1),
    fila("2026-09-24", N9, 0, 0, 0),
    fila("2026-09-25", N9, 0, 0, 0),
    fila("2026-09-26", N9, 0, 0, 0),
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(m9, s.get(clave(N9)), undefined, undefined, AHORA);
  const cerrada = r.semanasCerradas[0];
  check(cerrada.fin === "2026-09-20" && cerrada.inicio === "2026-09-14",
    `la cerrada va lun 14/09 → dom 20/09 -> ${cerrada.inicio}→${cerrada.fin}`);
  check(cerrada.evaluable && cerrada.cumple && cerca(cerrada.horas, 25),
    `25h aprobadas en la semana cerrada = verde -> ${cerrada.horas}h`);
  check(cerca(r.horasSemana, 4),
    `el domingo 20/09 NO entra en la semana nueva (semana vale 4h) -> ${r.horasSemana}`);
  check(r.semanasEnRacha >= 1, `la cadena arranca con esa semana -> ${r.semanasEnRacha}`);
}

// --- 10) Sin dato de aprobadas se deriva de producción ---------------------
{
  const N10 = "Sin Verificar";
  const m10 = { nombre: N10, horas_aprobadas: "0", prev_month: null };
  const filas = [
    fila("2026-09-21", N10, 8, 0),
    fila("2026-09-22", N10, 8, 0),
    fila("2026-09-23", N10, 8, 0),
    fila("2026-09-24", N10, 2, 0),
    fila("2026-09-25", N10, 0, 0),
    fila("2026-09-26", N10, 0, 0),
  ];
  const s = daily.indexarDaily(filas);
  const r = calc(m10, s.get(clave(N10)), undefined, undefined, AHORA);
  check(cerca(r.horasSemana, 26),
    `sin apr verificado se usa producción−QC como estimación (26) -> ${r.horasSemana}`);
  check(r.faltanSemana === 0, "la meta no se marca como incumplida");
}

// --- 11) REGRESIÓN DEL BUG: el domingo de cierre NO se duplica -------------
{
  const N11 = "Domingo Contado";
  const m11 = { nombre: N11, horas_aprobadas: "0", prev_month: null };
  const filas = [
    ...["2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18", "2026-09-19"]
      .map((f) => fila(f, N11, 0, 0, 0)),
    fila("2026-09-20", N11, 1.85, 0, 1.85), // domingo de cierre (semana anterior)
    fila("2026-09-21", N11, 4, 0, 4),
    fila("2026-09-22", N11, 4, 0, 4),
    fila("2026-09-23", N11, 4, 0, 4),
    fila("2026-09-24", N11, 4, 0, 4),
    fila("2026-09-25", N11, 4, 0, 4),
    fila("2026-09-26", N11, 2, 0, 2),
    fila("2026-09-27", N11, 2, 0, 2),
  ];
  const s = daily.indexarDaily(filas);
  // Domingo 27/09 21:30 Caracas: la semana 21→27 ya cerró.
  const r = calc(m11, s.get(clave(N11)), undefined, undefined, new Date("2026-09-28T01:30:00Z"));
  const c0 = r.semanasCerradas[0];
  check(c0.inicio === "2026-09-21" && c0.fin === "2026-09-27" && cerca(c0.horas, 24),
    `la semana 21→27 vale 24h (sin sumar el domingo 20) -> ${c0.horas}`);
  check(!c0.cumple,
    "24h < 25h: ROJA (con la ventana de 8 días salía 25.85 VERDE duplicando el domingo)");
  const c1 = r.semanasCerradas[1];
  check(c1.fin === "2026-09-20" && cerca(c1.horas, 1.85),
    `el domingo 20/09 cuenta UNA sola vez, en su semana -> ${c1.horas}`);
  check(cerca(c0.horas + c1.horas, 25.85),
    `partición: 21→27 más 14→20 suman 25.85 sin duplicar -> ${c0.horas + c1.horas}`);
}

// --- 12) CASO REAL KAREGLY: la suma de las semanas ES el total del mes -----
{
  const NK = "Karegly Nitokris Navarro Castillo";
  const mk = { nombre: NK, horas_aprobadas: "0", prev_month: null };
  // daily_podio real nov-dic 2026 (04/12 y 05/12 ya reparados desde el
  // detalle por video: 8 videos = 1.51h y 5 videos = 1.41h, todo aprobado).
  const datos = {
    "2026-11-22": [0, 0], "2026-11-23": [0, 0], "2026-11-24": [0, 0], "2026-11-25": [0, 0],
    "2026-11-26": [0, 0], "2026-11-27": [0, 0], "2026-11-28": [0, 0], "2026-11-29": [0, 0],
    "2026-11-30": [0, 0],
    "2026-12-01": [0, 0], "2026-12-02": [0, 0], "2026-12-03": [2.3, 2.3],
    "2026-12-04": [1.51, 1.51], "2026-12-05": [1.41, 1.41], "2026-12-06": [3.6, 3.6],
    "2026-12-07": [5.6, 5.6], "2026-12-08": [6.2, 6.2], "2026-12-09": [2.2, 2.2],
    "2026-12-10": [5.8, 5.8], "2026-12-11": [4.3, 4.3], "2026-12-12": [4.5, 4.5],
    "2026-12-13": [5.3, 5.3],
    "2026-12-14": [0, 0], "2026-12-15": [0.8, 0.2], "2026-12-16": [0.1, 0.1],
    "2026-12-17": [5.5, 5.5], "2026-12-18": [5.5, 5.5], "2026-12-19": [2.3, 2.0],
    "2026-12-20": [0, 0],
    "2026-12-21": [4.5, 4.1], "2026-12-22": [3.7, 3.7], "2026-12-23": [7, 7],
    "2026-12-24": [3.7, 3.7], "2026-12-25": [0.3, 0.3], "2026-12-26": [3.9, 3.9],
    "2026-12-27": [0.5, 0.5], "2026-12-28": [0, 0],
  };
  const filasK = Object.entries(datos).map(([f, [pr, ap]]) =>
    fila(f, NK, pr, Math.max(0, pr - ap), ap)
  );
  const dec = Object.entries(datos).filter(([f]) => f.startsWith("2026-12"));
  const mesK = {
    nombre: NK,
    horas_mes: dec.reduce((a, [, v]) => a + v[0], 0),
    horas_qc: dec.reduce((a, [, v]) => a + Math.max(0, v[0] - v[1]), 0),
    horas_aprobadas_mes: dec.reduce((a, [, v]) => a + v[1], 0),
    dias_produccion: dec.filter(([, v]) => v[0] > 0).length,
    cobertura_desde: "2026-12-01", dias_cubiertos: 28, mes_cubierto: true, verificado: true,
  };
  const sK = daily.indexarDaily(filasK);
  // Lunes 28/12/2026 12:00 Caracas (la fecha de la captura reportada).
  const rK = calc(mk, sK.get(clave(NK)), undefined, mesK, new Date("2026-12-28T16:00:00Z"));

  const aprob = rK.bucketsMes.map((b) => [b.inicio, b.fin, +b.horas.toFixed(2)]);
  check(rK.bucketsMes.length === 5,
    `diciembre se parte en 5 recortes -> ${rK.bucketsMes.length}`);
  check(cerca(rK.horasMesBucketsAprobadas, 79.22, 1e-9) && cerca(rK.horasMesBucketsAprobadas, mesK.horas_aprobadas_mes, 1e-9),
    `INVARIANTE aprobadas: suma de semanas = total del mes (79.22) -> ${rK.horasMesBucketsAprobadas}`);
  check(cerca(rK.horasMesBucketsProducidas, 80.52, 1e-9) && cerca(rK.horasMesBucketsProducidas, mesK.horas_mes, 1e-9),
    `INVARIANTE producidas: suma de semanas = total del mes (80.52) -> ${rK.horasMesBucketsProducidas}`);
  check(rK.verdes === 1 && rK.semanasCerradasMes === 4,
    `verdes del mes 1/4 (solo la semana del 13/12) -> ${rK.verdes}/${rK.semanasCerradasMes}`);
  const b13 = rK.bucketsMes.find((b) => b.fin === "2026-12-13");
  check(!!b13 && cerca(b13.horas, 33.9) && b13.cumple,
    `semana que cierra dom 13/12 = 33.9h verde (planilla: 33.92) -> ${b13?.horas}`);
  const b27 = rK.bucketsMes.find((b) => b.fin === "2026-12-27");
  check(!!b27 && cerca(b27.horas, 23.2) && cerca(b27.producidas, 23.6) && !b27.cumple,
    `semana que cierra dom 27/12 = 23.2h aprob. / 23.6h prod. (planilla 23.24/23.58) -> ${b27?.horas}/${b27?.producidas}`);
  const b06 = rK.bucketsMes.find((b) => b.fin === "2026-12-06");
  check(!!b06 && b06.inicio === "2026-12-01" && cerca(b06.horas, 8.82),
    `primer recorte dic (01→06) = 8.82h con los días reparados -> ${b06?.horas}`);
  check(rK.bucketsMes[0].enCurso === true && rK.bucketsMes[0].inicio === "2026-12-28",
    "el último recorte es la semana en curso (28/12 → hoy)");
  check(rK.totalVerdes === 1 && rK.totalEvaluadas === 5,
    `histórico: 1/5 evaluables (pre-ingreso no cuenta) -> ${rK.totalVerdes}/${rK.totalEvaluadas}`);
  check(rK.dias.length === 7 && rK.dias[0].fecha === "2026-12-28" && rK.historial[0].inicio === "2026-12-28",
    `rejilla e historial en curso arrancan el lunes 28/12 -> ${rK.dias[0].fecha}`);

  // Guardamos el fixture para el borde del domingo (sección 13).
  globalThis.__filasK = filasK; globalThis.__sK = sK; globalThis.__mk = mk; globalThis.__mesK = mesK;
}

// --- 13) Borde domingo 20:01: la semana rota en el instante correcto -------
{
  const sK = globalThis.__sK, mk = globalThis.__mk, mesK = globalThis.__mesK;
  const antes = calc(mk, sK.get(clave(mk.nombre)), undefined, mesK, new Date("2026-12-27T23:00:00Z")); // dom 19:00
  check(antes.semana.fin === "2026-12-27" && antes.dias[6].fecha === "2026-12-27" && antes.dias[6].esHoy,
    `domingo 19:00: la semana vigente aún es la que cierra hoy -> ${antes.semana.fin}`);
  check(antes.semanasCerradas[0].fin === "2026-12-20",
    `domingo 19:00: la última cerrada es la del 20/12 -> ${antes.semanasCerradas[0].fin}`);
  const despues = calc(mk, sK.get(clave(mk.nombre)), undefined, mesK, new Date("2026-12-28T01:00:00Z")); // dom 21:00
  check(despues.semana.fin === "2027-01-03" && despues.dias[0].fecha === "2026-12-28" && !despues.dias.some((d) => d.esHoy),
    `domingo 21:00: ya corre la semana nueva (lun 28/12) -> ${despues.semana.fin}`);
  check(despues.semanasCerradas[0].fin === "2026-12-27" && cerca(despues.semanasCerradas[0].horas, 23.2),
    `domingo 21:00: la semana del 27/12 ya cerró con 23.2h -> ${despues.semanasCerradas[0].horas}`);
  check(despues.diasRestantes === 7,
    `domingo 21:00 quedan 7 jornadas por producir -> ${despues.diasRestantes}`);
}

// --- 14) podio_semanal: respaldo validado, nunca por encima de las filas ---
{
  const NK = mkNombre();
  function mkNombre() { return "Karegly Nitokris Navarro Castillo"; }
  const mk = { nombre: NK, horas_aprobadas: "0", prev_month: null };
  const AHORA_K = new Date("2026-12-28T16:00:00Z");
  const filaSemanal = (inicio, fin, prob, apr, dias) => ({
    semana: fin, nombre: NK, fecha_inicio: inicio, fecha_fin: fin,
    horas_producidas: prob, horas_aprobadas: apr, horas_en_espera_qc: prob - apr,
    dias_registrados: dias, dias_con_produccion: 7, dias_con_aprobacion: 7,
    mejor_dia: null, mejor_fecha: null,
  });

  // Sin serie diaria: la tabla lun→dom (7 días) sí respalda.
  const s14a = daily.indexarSemanal([filaSemanal("2026-12-21", "2026-12-27", 31, 30, 7)]);
  const rA = daily.computeRachaDaily(mk, undefined, s14a.get(clave(NK)), undefined, 0, null, AHORA_K);
  check(rA.semanasCerradas[0].desdeTabla === true && cerca(rA.semanasCerradas[0].horas, 30) && rA.semanasCerradas[0].cumple,
    `sin filas diarias respalda la tabla en ventana lun→dom -> ${rA.semanasCerradas[0].horas}h`);

  // Fila vieja dom→dom (8 días) sin serie: se ignora (no es evaluable).
  const s14b = daily.indexarSemanal([filaSemanal("2026-12-20", "2026-12-27", 99, 99, 8)]);
  const rB = daily.computeRachaDaily(mk, undefined, s14b.get(clave(NK)), undefined, 0, null, AHORA_K);
  check(rB.semanasCerradas[0].evaluable === false,
    `fila vieja con inicio domingo se ignora -> evaluable=${rB.semanasCerradas[0].evaluable}`);

  // Fila lun→dom pero parcial (3 días registrados): no respalda una semana.
  const s14c = daily.indexarSemanal([filaSemanal("2026-12-21", "2026-12-27", 9, 9, 3)]);
  const rC = daily.computeRachaDaily(mk, undefined, s14c.get(clave(NK)), undefined, 0, null, AHORA_K);
  check(rC.semanasCerradas[0].evaluable === false,
    "fila parcial (3 días) no se usa como semana completa");

  // Con serie diaria completa, la tabla inflada NO manda: mandan las filas.
  const sK = globalThis.__sK;
  const s14d = daily.indexarSemanal([filaSemanal("2026-12-20", "2026-12-27", 99, 99, 8)]);
  const rD = daily.computeRachaDaily(mk, sK.get(clave(NK)), s14d.get(clave(NK)), globalThis.__mesK, 0, null, AHORA_K);
  check(cerca(rD.semanasCerradas[0].horas, 23.2),
    `con filas diarias la tabla inflada no manda (23.2, no 99) -> ${rD.semanasCerradas[0].horas}`);
}

// --- 15) Contraste con volcado real (si existe) -----------------------------
try {
  const volcado = JSON.parse(readFileSync("scripts/podio_daily_dump.json", "utf8"));
  const mapa = daily.construirRachaDailyMap(
    volcado.members, volcado.daily, volcado.mes, volcado.semanal ?? [], new Map(), new Date()
  );
  let rotas = 0;
  for (const r of mapa.values()) {
    const suma = r.bucketsMes.reduce((a, b) => a + b.horas, 0);
    if (Math.abs(suma - r.horasMesBucketsAprobadas) > 0.05) rotas++;
  }
  check(rotas === 0, `volcado real: la suma de buckets cuadra en ${mapa.size} agentes (rotas: ${rotas})`);
} catch (e) {
  if (e.code !== "ENOENT") console.log("(volcado no legible:", e.message + ")");
}

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);
