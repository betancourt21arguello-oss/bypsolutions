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

// ---------------------------------------------------------------------------
// LA VENTANA, en palabras.
//
// Importa porque la clave sola ("2026-10-02") no dice que el dia empieza la noche
// del 1. Es el dato que hace que "solo muestre los logins reales de HOY" sea
// comprobable por quien lee, y no solo por quien escribe el codigo.
// ---------------------------------------------------------------------------
const v = f.ventanaDiaInforme("2026-10-02");
check("la ventana abre el día ANTERIOR", v.inicio === "2026-10-01", v.inicio);
check("la ventana cierra en el día de la clave", v.fin === "2026-10-02", v.fin);
check("abre a las 8:01 pm", v.inicioTexto.endsWith("8:01 pm"), v.inicioTexto);
check("cierra a las 8:00 pm", v.finTexto.endsWith("8:00 pm"), v.finTexto);
check("el texto nombra las dos puntas", v.texto === "del 1/10 8:01 pm al 2/10 8:00 pm", v.texto);

// Cruce de mes: el 1 de mes abre en el ultimo dia del anterior.
const vMes = f.ventanaDiaInforme("2026-10-01");
check("cruce de mes: 1/10 abre el 30/9", vMes.inicio === "2026-09-30", vMes.inicio);
check("cruce de mes: texto correcto", vMes.texto === "del 30/9 8:01 pm al 1/10 8:00 pm", vMes.texto);

// ---------------------------------------------------------------------------
// LAS HORAS QUE ENTRAN: solo las del dia del informe.
//
// Este es el banco del error que se corrigio. `podio_hoy` esta definida en SQL
// como `daily_podio WHERE fecha = max(fecha)`: es la ULTIMA captura, no la del
// dia que se reporta. Tomarla tal cual hacia que un tablero mostrara las horas
// de AYER como si fueran las de HOY — 25 verdes y 42,75 h del 1 de octubre en el
// parte del 2 — que es exactamente la acusacion que el portal no puede hacer.
//
// El corte: solo entran las filas cuya `fecha` es la del dia del informe.
// ---------------------------------------------------------------------------
const { construirInforme } = await cargar("aitrainer/informediario/src/lib/metricas.ts");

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

const EQUIPO = roster(["Ana Trabajo", "Beto Trabajo", "Carla No"]);
const fila = (nombre, horas, fecha, provisional = false) => ({
  nombre,
  fecha,
  horas_del_dia: horas,
  rank_dia: null,
  personas_activas_dia: null,
  mediana_equipo_dia: null,
  mediana_activa_dia: null,
  ratio_vs_mediana_activa_dia: null,
  delta_vs_mediana_dia: null,
  promedio_ventana_14d: null,
  promedio_periodo_sitio: null,
  ratio_periodo_sitio: null,
  clasificacion: null,
  es_provisional: provisional,
});
const DIA = "2026-10-02";
const base = { fecha: DIA, fechaCalendario: DIA, roster: EQUIPO, informeHoy: [], daily: [], informe7d: [] };


// 1) El caso real: la fuente trae AYER, el informe es de HOY.
const r1 = construirInforme({
  ...base,
  podioHoy: [
    fila("Ana Trabajo", 6, "2026-10-01"),
    fila("Beto Trabajo", 5, "2026-10-01"),
    fila("Carla No", 0, "2026-10-01"),
  ],
  ahora: caracas(2026, 10, 2, 10, 0),
});
check("no toma las horas de AYER", r1.kpis.horasHechas === 0, String(r1.kpis.horasHechas));
check("el día SIN captura se declara", r1.captura.hay === false, String(r1.captura.hay));
check("dice cuál es el último disponible", r1.captura.ultimaDisponible === "2026-10-01", String(r1.captura.ultimaDisponible));
check("nadie queda verde por datos de otro día", r1.kpis.verdes === 0, String(r1.kpis.verdes));
check(
  "los rojos sin captura NO son incidencias confirmadas",
  r1.kpis.rojosSinConfirmar === r1.kpis.rojos && r1.kpis.rojosSinConfirmar === 3,
  `${r1.kpis.rojosSinConfirmar}/${r1.kpis.rojos}`
);
check("la brecha se calcula igual (meta completa, sin dato de horas)", r1.kpis.brechaDiaria === 15, String(r1.kpis.brechaDiaria));

// 2) La fuente trae HOY: entra normal.
const r2 = construirInforme({
  ...base,
  podioHoy: [
    fila("Ana Trabajo", 6, DIA),
    fila("Beto Trabajo", 5, DIA),
    fila("Carla No", 0, DIA, true),
  ],
  ahora: caracas(2026, 10, 2, 10, 0),
});
check("con captura del día, las horas entran", r2.kpis.horasHechas === 11, String(r2.kpis.horasHechas));
check("con captura, hay = true", r2.captura.hay === true, String(r2.captura.hay));
check("con captura no quedan sin confirmar", r2.kpis.rojosSinConfirmar === 0, String(r2.kpis.rojosSinConfirmar));
check("el verde real se reconoce", r2.kpis.verdes === 2, String(r2.kpis.verdes));
check("la brecha se descuenta de las horas reales", r2.kpis.brechaDiaria === 5, String(r2.kpis.brechaDiaria));
check("marca la captura provisional", r2.captura.provisional === true, String(r2.captura.provisional));

// 3) MEZCLA: si la fuente trae los dos dias, el otro se descarta.
const r3 = construirInforme({
  ...base,
  podioHoy: [
    fila("Ana Trabajo", 6, DIA),
    fila("Beto Trabajo", 99, "2026-10-01"),
    fila("Carla No", 0, DIA),
  ],
  ahora: caracas(2026, 10, 2, 10, 0),
});
check("con los dos días en la fuente, solo cuenta el del informe", r3.kpis.horasHechas === 6, String(r3.kpis.horasHechas));
check("el verde ajeno no entra", r3.kpis.verdes === 1, String(r3.kpis.verdes));

// 4) DESPUÉS de las 8:01 pm el día del informe ya es el siguiente, y las horas de
//    HOY de calendario (que incluyen las de 20:01 en adelante) NO son suyas.
const r4 = construirInforme({
  ...base,
  fecha: "2026-10-03",
  fechaCalendario: "2026-10-03",
  podioHoy: [fila("Ana Trabajo", 8, "2026-10-02"), fila("Beto Trabajo", 4, "2026-10-02")],
  ahora: caracas(2026, 10, 2, 20, 30),
});
check("a las 20:30 no se usan las horas del día que acaba de cerrar", r4.kpis.horasHechas === 0, String(r4.kpis.horasHechas));
check("a las 20:30 el día nuevo se declara sin captura", r4.captura.hay === false, String(r4.captura.hay));
check("a las 20:30 el último disponible es el día que cerró", r4.captura.ultimaDisponible === "2026-10-02", String(r4.captura.ultimaDisponible));

// 5) El inverso: un día viejo con captura propia SÍ cuenta sus horas. El corte
//    descarta el dia equivocado, no todas las horas.
const r5 = construirInforme({
  ...base,
  fecha: "2026-10-01",
  fechaCalendario: "2026-10-01",
  podioHoy: [fila("Ana Trabajo", 7, "2026-10-01"), fila("Beto Trabajo", 0, "2026-10-01")],
  ahora: caracas(2026, 10, 2, 10, 0),
});
check("un día con captura propia sí muestra sus horas", r5.kpis.horasHechas === 7, String(r5.kpis.horasHechas));

console.log(`\n${fallos === 0 ? "TODO OK" : `${fallos} FALLOS`} — ${ok} pruebas`);
process.exit(fallos === 0 ? 0 : 1);
