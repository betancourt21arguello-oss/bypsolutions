// Banco de pruebas del motor de ACTIVIDAD de Minute (estados 7/15 días).
//
// Uso: node scripts/_test_actividad_login.mjs
//
// Cubre portal-app/src/lib/actividad.ts (cruce de nombres por tokens,
// ventanas de 7 y 15 días, cobertura, regla de estado) y la rama de Minute
// de portal-app/src/lib/activacionAuto.ts (el diálogo de auto-activación).
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `
      export { esMismoAgenteMinute, computeActividad, estadoPorActividad,
               estadoVisible, filaConLogin }
        from "./portal-app/src/lib/actividad.ts";
      export { computeActivacion, resumenActivacion }
        from "./portal-app/src/lib/activacionAuto.ts";
    `,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
});

const mod = await import(
  "data:text/javascript;base64," +
    Buffer.from(salida.outputFiles[0].text).toString("base64")
);

const {
  esMismoAgenteMinute,
  computeActividad,
  estadoPorActividad,
  estadoVisible,
  computeActivacion,
} = mod;

let fallos = 0;
function ok(cond, msg) {
  if (cond) {
    console.log("  ✓", msg);
  } else {
    fallos++;
    console.error("  ✗", msg);
  }
}

console.log("1) Cruce de nombres (roster corto ↔ credencial completo)");
ok(esMismoAgenteMinute("Alejandro Davila", "Alejandro Eduardo Davila Gutiérrez"),
  "forma corta ↔ forma completa");
ok(esMismoAgenteMinute("ÁLVARO  Sepúlveda", "alvaro sepulveda"),
  "normalización de tildes y espacios");
ok(!esMismoAgenteMinute("Jesus Rodriguez", "Jonathan Jose Ruiz Perez"),
  "personas distintas no cruzan");
ok(!esMismoAgenteMinute("Luis", "Luis Diaz Perez"),
  "un solo token nunca cruza");
ok(esMismoAgenteMinute("Carlene Miclos", "Carlene Miclos"),
  "igualdad exacta");
ok(!esMismoAgenteMinute("", "Alguien"), "nombre vacío no cruza");

console.log("2) Ventanas de 7 y 15 días + cobertura");
// Referencia: 2026-12-11 (jueves). 7 días = 2026-12-05..2026-12-11;
// 15 días = 2026-11-27..2026-12-11.
const HOY = new Date("2026-12-11T16:00:00Z");
const filas = [
  // hoy, con login
  { fecha: "2026-12-11", nombre: "Andy Meca", minutos: 30, logged_in: true, confiable: true },
  // hace 3 días (dentro de 7)
  { fecha: "2026-12-08", nombre: "Andy Meca", minutos: 12.5, logged_in: true, confiable: true },
  // hace 10 días (fueras de 7, dentro de 15)
  { fecha: "2026-12-01", nombre: "Andy Meca", minutos: 40, logged_in: true, confiable: true },
  // confiable=false: no suma ni da cobertura
  { fecha: "2026-12-10", nombre: "Andy Meca", minutos: 999, logged_in: true, confiable: false },
  // forma completa vs. roster corto
  { fecha: "2026-12-09", nombre: "Alejandro Eduardo Davila Gutiérrez", minutos: 5, logged_in: true, confiable: true },
  // cobertura pero cero minutos → elegible para "inactivo"
  { fecha: "2026-12-02", nombre: "Albany Acosta", minutos: 0, logged_in: false, confiable: true },
  // fuera de la ventana de 15 días → no cuenta
  { fecha: "2026-11-01", nombre: "Albany Acosta", minutos: 50, logged_in: true, confiable: true },
];
const act = computeActividad(
  ["Andy Meca", "Alejandro Davila", "Albany Acosta", "Sin Filas Alguien"],
  filas,
  HOY,
);
const andy = act.get("andy meca");
ok(andy.minutos7 === 42.5, `Andy: 30 + 12.5 = 42.5 min en 7 días (recibió ${andy.minutos7})`);
ok(andy.minutos15 === 82.5, `Andy: +40 min en 15 días (recibió ${andy.minutos15})`);
ok(andy.filas15 === 3, `Andy: 3 filas confiables en 15 días (recibió ${andy.filas15})`);
ok(andy.conLoginHoy === true, "Andy: login hoy");
ok(andy.ultimoLogin === "2026-12-11", "Andy: último login = hoy");
const alex = act.get("alejandro davila");
ok(alex && alex.minutos7 === 5, "Alejandro: minutos del nombre completo atribuidos al corto");
const albany = act.get("albany acosta");
ok(albany.minutos15 === 0 && albany.filas15 === 1,
  "Albany: 0 minutos pero con cobertura (la fila vieja queda fuera)");
ok(albany.ultimoLogin === null, "Albany: sin login registrado");
const sinFilas = act.get("sin filas alguien");
ok(sinFilas && sinFilas.filas15 === 0 && sinFilas.minutos7 === 0,
  "Sin filas: cero absoluto (sin cobertura)");

console.log("3) Regla de estado (7/15 días)");
ok(estadoPorActividad(andy, null) === "activo",
  "≥1 min en 7 días → activo");
ok(estadoPorActividad(albany, null) === "inactivo",
  "0 min en 15 días con cobertura → inactivo");
ok(estadoPorActividad(albany, "activo") === "activo",
  "la reactivación manual (guardado activo) respeta el estado");
ok(estadoPorActividad(sinFilas, null) === null,
  "sin cobertura → se conserva el guardado");
ok(estadoPorActividad(sinFilas, "en proceso") === null,
  "sin cobertura, guardado 'en proceso' → sin cambio");
ok(estadoPorActividad(undefined, "inactivo") === null &&
  estadoVisible(undefined, "inactivo") === "inactivo",
  "sin datos no degrada ni pisa el guardado");
ok(estadoPorActividad({ minutos7: 1, minutos15: 1, filas15: 2, conLoginHoy: true, ultimoLogin: "2026-12-11" }, "inactivo") === "activo",
  "la evidencia de hoy manda sobre el guardado inactivo");
ok(estadoPorActividad(albany, "debe entregar headmount") === "inactivo",
  "0 min/15d convierte cualquier estado guardado (salvo activo)");
// Caso intermedio: actividad entre 8 y 15 días, nada en 7.
const antiguo = { minutos7: 0, minutos15: 20, filas15: 4, conLoginHoy: false, ultimoLogin: "2026-12-02" };
ok(estadoPorActividad(antiguo, "en proceso") === null,
  "caso intermedio (activó hace 8-15 días) → se conserva el guardado");

console.log("4) Auto-activación: rama de Minute manda cuando hay cobertura");
const miembros = [
  { nombre: "Andy Meca", horasAprobadas: "0", estado: null },
  { nombre: "Albany Acosta", horasAprobadas: "120", estado: "activo" },
  { nombre: "Sin Filas Alguien", horasAprobadas: "0", estado: null },
  { nombre: "Produsidor Viejito", horasAprobadas: "80", estado: "activo" },
];
const filasPodio = [
  // Sin Filas: 0 horas en 7 días pero con historial → fallback de horas.
  { nombre: "Sin Filas Alguien", fecha: "2026-12-02", horasDelDia: 6 },
  // Produsidor: sin Minute, con horas hoy → fallback lo mantiene activo (ya
  // está activo → no debe sugerir cambio).
  { nombre: "Produsidor Viejito", fecha: "2026-12-11", horasDelDia: 7 },
];
const actAuto = computeActivacion(miembros, filasPodio, HOY, act);
const porNombre = Object.fromEntries(actAuto.map((a) => [a.nombre, a]));
ok(porNombre["Andy Meca"].estadoSugerido === "activo",
  "Minute: Andy sin horas pero con 42.5 min → sugerido activo");
ok(porNombre["Albany Acosta"].estadoSugerido === "inactivo",
  "Minute: Albany con 0 min/15d → sugerido inactivo (aunque tiene horas guardadas)");
ok(porNombre["Sin Filas Alguien"].estadoSugerido === "inactivo",
  "sin Minute: fallback por horas → 0 h en 7 días con historial → inactivo");
ok(porNombre["Produsidor Viejito"].estadoSugerido === null,
  "sin Minute: ya está activo y produjo hoy → sin cambio (no reescribe)");
const resumen = mod.resumenActivacion(actAuto);
ok(resumen.activados === 1 && resumen.inactivados === 2 && resumen.cambios.length === 3,
  `resumen: 1 activado / 2 inactivados (recibió ${resumen.activados}/${resumen.inactivados})`);

if (fallos > 0) {
  console.error(`\n${fallos} comprobación(es) fallaron.`);
  process.exit(1);
}
console.log("\nTodas las comprobaciones pasaron.");
