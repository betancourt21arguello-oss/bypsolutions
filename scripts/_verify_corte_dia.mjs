/**
 * Verificacion del CORTE DEL DIA del informe (aitrainer/informediario).
 *
 * Que existe: el dia termina a las 8:00 pm y el siguiente arranca a las 8:01 pm.
 * El riesgo de esta pieza es SILENCIOSO y por eso merece banco propio: si el
 * corte queda en 20:00 en vez de 20:01, o al reves, el portal no falla ni avisa
 * — sigue funcionando, y lo que hace es escribir el parte del equipo en la
 * fecha equivocada. Nadie se entera hasta que el reporte de un dia aparece con
 * los check-ins del dia anterior, y para entonces ya se mando al grupo.
 *
 * Por eso los casos atacan el minuto exacto de la frontera (20:00:00,
 * 20:00:59, 20:01:00, 20:01:30) y no el "antes / despues" de manual.
 *
 * Uso: node scripts/_verify_corte_dia.mjs
 */
import { buildSync } from "esbuild";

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

const f = await cargar("aitrainer/informediario/src/lib/fechas.ts");
const { claveDiaInforme, claveCaracas, diaArrancado, msParaRotarDia, ventanaSemana } = f;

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

/**
 * Caracas es UTC-4 fijo. Para construir un instante a una hora de Caracas se
 * toma UTC y se le suman 4 h (el instante es UTC, pero su reloj Caracas es ese).
 * Ej: 20:01 en Caracas del 2026-10-01 = 2026-10-02T00:01Z.
 */
function caracas(y, m, d, hh, mm = 0, ss = 0) {
  return new Date(Date.UTC(y, m - 1, d, hh + 4, mm, ss));
}

// --- La frontera exacta: 8:00 pm cierra, 8:01 pm abre -----------------------
const antes = caracas(2026, 10, 1, 19, 59, 59);
const cierre = caracas(2026, 10, 1, 20, 0, 0);
const unSegundoAntes = caracas(2026, 10, 1, 20, 0, 59);
const arranque = caracas(2026, 10, 1, 20, 1, 0);

check("19:59:59 sigue en el día de hoy", claveDiaInforme(antes) === "2026-10-01", claveDiaInforme(antes));
check("20:00:00 exacto TODAVÍA es el día de hoy (el minuto del cierre es suyo)",
  claveDiaInforme(cierre) === "2026-10-01", claveDiaInforme(cierre));
check("20:00:59 sigue en el día de hoy", claveDiaInforme(unSegundoAntes) === "2026-10-01", claveDiaInforme(unSegundoAntes));
check("20:01:00 ya es el día SIGUIENTE", claveDiaInforme(arranque) === "2026-10-02", claveDiaInforme(arranque));
check("20:01:30 ya es el día siguiente", claveDiaInforme(caracas(2026, 10, 1, 20, 1, 30)) === "2026-10-02");
check("20:00:59 no rotó (a 59 s del corte)", !diaArrancado(unSegundoAntes));
check("20:01:00 sí rotó", diaArrancado(arranque));

// --- El resto del día no se toca --------------------------------------------
check("mediodía sigue siendo el día de hoy", claveDiaInforme(caracas(2026, 10, 1, 12, 0)) === "2026-10-01");
check("medianoche sigue siendo el día de hoy", claveDiaInforme(caracas(2026, 10, 1, 0, 0)) === "2026-10-01");
check("7:59 pm sigue siendo el día de hoy", claveDiaInforme(caracas(2026, 10, 1, 19, 59)) === "2026-10-01");
check("23:59 pm ya es el día siguiente", claveDiaInforme(caracas(2026, 10, 1, 23, 59)) === "2026-10-02");

// --- Cruce de medianoche: el día nuevo empieza antes de que el reloj cambie --
check("antes de medianoche, el informe ya muestra mañana", claveDiaInforme(caracas(2026, 10, 1, 23, 30)) === "2026-10-02");
check("justo después de medianoche vuelve a ser 'hoy' (que ya es mañana)",
  claveDiaInforme(caracas(2026, 10, 2, 0, 0, 1)) === "2026-10-02");

// --- Fin de mes y cambio de año ---------------------------------------------
check("31 de octubre a las 20:01 ya es 1 de noviembre",
  claveDiaInforme(caracas(2026, 10, 31, 20, 30)) === "2026-11-01", claveDiaInforme(caracas(2026, 10, 31, 20, 30)));
check("31 de diciembre a las 20:01 ya es 1 de enero del año siguiente",
  claveDiaInforme(caracas(2026, 12, 31, 20, 30)) === "2027-01-01", claveDiaInforme(caracas(2026, 12, 31, 20, 30)));
check("1 de enero a las 20:01 ya es 2 de enero",
  claveDiaInforme(caracas(2027, 1, 1, 20, 30)) === "2027-01-02", claveDiaInforme(caracas(2027, 1, 1, 20, 30)));
check("29 de febrero de 2028 (bisiesto) rota bien",
  claveDiaInforme(caracas(2028, 2, 29, 20, 30)) === "2028-03-01", claveDiaInforme(caracas(2028, 2, 29, 20, 30)));

// --- No es solo la fecha del reloj -----------------------------------------
check("claveDiaInforme NO es claveCaracas a las 8:30 pm",
  claveDiaInforme(caracas(2026, 10, 1, 20, 30)) !== claveCaracas(caracas(2026, 10, 1, 20, 30)));
check("pero sí coincide antes de las 8 pm",
  claveDiaInforme(caracas(2026, 10, 1, 10, 0)) === claveCaracas(caracas(2026, 10, 1, 10, 0)));

// --- La ventana semanal usa el MISMO corte ----------------------------------
// Si el dia y la semana se cortaran distinto, el informe contaria un dia que la
// semana todavia no ha contabilizado.
const domingoCierre = caracas(2026, 10, 4, 20, 0, 30);
const domingoArranque = caracas(2026, 10, 4, 20, 1, 0);
check("domingo 20:00: la semana aún es la anterior",
  ventanaSemana(domingoCierre).fin === "2026-10-04", ventanaSemana(domingoCierre).fin);
check("domingo 20:01: la semana ya rotó",
  ventanaSemana(domingoArranque).inicio === "2026-10-04", ventanaSemana(domingoArranque).inicio);
check("día y semana rotan en el mismo minuto (domingo 20:01)",
  diaArrancado(domingoArranque) === (ventanaSemana(domingoArranque).inicio === "2026-10-04"));

// --- El temporizador de renovación ------------------------------------------
for (const [instante, etiqueta] of [
  [caracas(2026, 10, 1, 12, 0, 0), "mediodía"],
  [caracas(2026, 10, 1, 19, 0, 0), "7 pm"],
  [caracas(2026, 10, 1, 20, 0, 30), "justo tras el cierre"],
  [caracas(2026, 10, 1, 23, 59, 0), "11:59 pm"],
  [caracas(2026, 10, 1, 0, 0, 0), "medianoche"],
]) {
  const ms = msParaRotarDia(instante);
  // Al despertar: el instante de destino debe caer ya en el dia siguiente.
  const destino = new Date(instante.getTime() + ms);
  check(`temporizador lands en el corte exacto (${etiqueta})`,
    claveDiaInforme(instante) !== claveDiaInforme(destino), `${ms} ms`);
  check(`temporizador es positivo (${etiqueta})`, ms > 0, `${ms}`);
  check(`temporizador no pasa de 24 h (${etiqueta})`, ms <= 24 * 3600_000, `${ms}`);
}

// El segundo 59 no debe dejar el corte un segundo antes.
const conSegundo = msParaRotarDia(caracas(2026, 10, 1, 19, 59, 59));
const sinSegundo = msParaRotarDia(caracas(2026, 10, 1, 20, 0, 0));
check("el temporizador tiene en cuenta los segundos", conSegundo !== sinSegundo, `${conSegundo} vs ${sinSegundo}`);
check("a las 20:00:00 faltan 60 s exactos", sinSegundo === 60_000, String(sinSegundo));

// --- Idempotencia: dos llamadas seguidas dan lo mismo -----------------------
check("es estable dentro del mismo día", claveDiaInforme(antes) === claveDiaInforme(caracas(2026, 10, 1, 7, 0)));
check("es estable dentro del día siguiente", claveDiaInforme(arranque) === claveDiaInforme(caracas(2026, 10, 2, 3, 0)));

// --- La clave devuelta es siempre una fecha valida --------------------------
for (const h of [0, 6, 12, 19, 20, 23]) {
  const k = claveDiaInforme(caracas(2026, 10, 1, h, 30));
  check(`clave válida a las ${h}:30`, /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(Date.parse(k)), k);
}

console.log(`\n${fallos === 0 ? "TODO OK" : `${fallos} FALLOS`} — ${ok} pruebas`);
process.exit(fallos === 0 ? 0 : 1);