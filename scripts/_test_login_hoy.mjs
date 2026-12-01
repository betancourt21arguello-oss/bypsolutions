/**
 * Banco de pruebas de portal-app/src/lib/loginHoy.ts
 *
 * Por que existe: los cuatro contadores de "Mi equipo" se muestran en una
 * tarjeta que un supervisor mira durante el turno para decidir a quien llama.
 * Un criterio mal copiado no rompe la app: paints a todo el equipo de rojo a
 * las 8 de la mañana, que es la peor falla posible en una pantalla de
 * incidencias (inventaria incidencias que no ocurrieron).
 *
 * Se empaqueta con esbuild y se carga como data: URL, igual que
 * scripts/_test_checkin_parser.mjs.
 *
 * Uso: node scripts/_test_login_hoy.mjs
 */
import { buildSync } from "esbuild";

const salida = buildSync({
  entryPoints: ["portal-app/src/lib/loginHoy.ts"],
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

const { tieneLoginHoy, cumpleMetaHoy, cruzarHeadmount, construirLoginHoy, sinLogin, sinMeta, noEncontrados, claveDiaOperativo } = mod;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};
const eq = (nombre, a, b) =>
  ok(nombre, JSON.stringify(a) === JSON.stringify(b), `esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`);

const m = (nombre, tieneHeadmount, horasHoy, tieneCheckin, tieneLoginMinute = false) => ({ nombre, tieneHeadmount, horasHoy, tieneCheckin, tieneLoginMinute });

// ---------------------------------------------------------------------------
// 1. El criterio: las DOS señales cuentan. Produjo sin avisar = entró.
// ---------------------------------------------------------------------------
ok("check-in solo cuenta como login", tieneLoginHoy({ tieneCheckin: true, horasHoy: 0 }));
ok("horas > 0 sin check-in cuenta como login", tieneLoginHoy({ tieneCheckin: false, horasHoy: 0.1 }));
ok("cero y sin check-in NO cuenta como login", !tieneLoginHoy({ tieneCheckin: false, horasHoy: 0 }));
ok("0.00 horas no es login (parseo deja 0 exacto)", !tieneLoginHoy({ tieneCheckin: false, horasHoy: 0.0 }));
ok("login automático de Minute cuenta como login", tieneLoginHoy({ tieneCheckin: false, horasHoy: 0, tieneLoginMinute: true }));
ok("sin login automático NO cuenta", !tieneLoginHoy({ tieneCheckin: false, horasHoy: 0, tieneLoginMinute: false }));

// ---------------------------------------------------------------------------
// 2. La meta diaria: 5 h, borde INCLUSIVE (>=), no >.
// ---------------------------------------------------------------------------
ok("5 h exactas cumplen la meta", cumpleMetaHoy(5));
ok("4.99 h no cumplen la meta", !cumpleMetaHoy(4.99));
ok("0 h no cumplen la meta", !cumpleMetaHoy(0));

// ---------------------------------------------------------------------------
// 3. Denominador: los sin headmount quedan FUERA, no en "sin login".
//    Este es el error que un filtro ingenuo ("con login = hay fila en podio")
//    cometería: contaría a los 15 placeholders de asesor comercial.
// ---------------------------------------------------------------------------
const EQUIPO = [
  m("Daymir Gabriela Rojas Ceballos", true, 6.2, false),
  m("Liliana Vanessa Castro Pereira", true, 0, false), // sin login
  m("Florimelda Sánchez Sanchez", true, 0, true),      // login por check-in, sin horas
  m("Brandy Yuleixy Cudris Alvarez", true, 5, false),   // login por horas, meta cumplida
  m("Albany Sofia Acosta Ramos", true, 3.4, false),     // login, sin meta
  m("Siulangel D'alto", false, 0, false),               // sin headmount -> fuera
  m("Asesor Comercial 003", false, 0, false),           // placeholder -> fuera
];

const resumen = construirLoginHoy(EQUIPO);
eq("evaluados = solo con headmount", resumen.evaluados, 5);
eq("sinHeadmount se declara aparte", resumen.sinHeadmount, 2);
eq("conLogin cuenta las dos señales", resumen.conLogin, 4);
eq("sinLogin solo al que no tiene ninguna", resumen.sinLogin, 1);
eq("conMeta cuenta los >= 5 h", resumen.conMeta, 2); // 6.2 y 5.0
eq("sinMeta = evaluados - conMeta", resumen.sinMeta, 3);

// El pie tiene que poder defenderse: evaluados + sinHeadmount = todo el roster.
ok("evaluados + sinHeadmount = tamaño del roster", resumen.evaluados + resumen.sinHeadmount === EQUIPO.length);

// ---------------------------------------------------------------------------
// 4. Roster vacío -> todo en cero. La UI muestra "—", pero el módulo no inventa.
// ---------------------------------------------------------------------------
eq("roster vacío da ceros", construirLoginHoy([]), {
  evaluados: 0, sinHeadmount: 0, conLogin: 0, sinLogin: 0, conMeta: 0, sinMeta: 0,
});

// ---------------------------------------------------------------------------
// 5. Cruce de headmount por normalizarNombre, NUNCA por ===.
//    get_equipo y get_equipo_global no escriben los nombres igual.
// ---------------------------------------------------------------------------
const GLOBAL = [
  { nombre: "Daymir Gabriela  Rojas Ceballos", tiene_headmount: true },  // espacio doble
  { nombre: "FLORIMELDA SÁNCHEZ SÁNCHEZ", tiene_headmount: true },      // mayúsculas + tildes
  { nombre: "Brandy Yuleixy Cudris Alvarez", tiene_headmount: false },
];
const roster = ["Daymir Gabriela Rojas Ceballos", "Florimelda Sánchez Sanchez", "Brandy Yuleixy Cudris Alvarez"];
const hm = cruzarHeadmount(roster, GLOBAL);
ok("espacio doble cruza", hm.get("daymir gabriela rojas ceballos") === true);
ok("tildes y mayúsculas cruzan", hm.get("florimelda sanchez sanchez") === true);
ok("sin headmount real queda false", hm.get("brandy yuleixy cudris alvarez") === false);

// Colisión de dos nombres que normalizan igual: gana el primer `true`.
const colision = cruzarHeadmount(
  ["Ana Lopez"],
  [
    { nombre: "Ana Lopez", tiene_headmount: false },
    { nombre: "ANA  LÓPEZ", tiene_headmount: true },
  ]
);
ok("en colisión gana el primer true", colision.get("ana lopez") === true);

// Un nombre que no existe en el global: FUERA del denominador, nunca "sin login".
const huerfano = cruzarHeadmount(["Persona Que No Existe"], GLOBAL);
ok("nombre no encontrado no se marca como evaluable", huerfano.get("persona que no existe") === false);

// ---------------------------------------------------------------------------
// 6. Listas de detalle: excluyen a los sin headmount y a los que sí cumple.
// ---------------------------------------------------------------------------
eq("sinLogin lista al que no entró", sinLogin(EQUIPO).map((x) => x.nombre), [
  "Liliana Vanessa Castro Pereira",
]);
eq("sinMeta lista a los que no llegan a 5 h", sinMeta(EQUIPO).map((x) => x.nombre), [
  "Liliana Vanessa Castro Pereira",
  "Florimelda Sánchez Sanchez",
  "Albany Sofia Acosta Ramos",
]);

// ---------------------------------------------------------------------------
// 7. "No encontrado" se avisa pero no se cuenta como incidencia.
//    No encontrada != sin login: podria ser un nombre mal escrito en el podium.
// ---------------------------------------------------------------------------
const vistos = new Set(["daymir gabriela rojas ceballos", "brandy yuleixy cudris alvarez"]);
const perdidos = noEncontrados(EQUIPO, vistos);
ok("los no encontrados se listan para diagnosticar", perdidos.includes("Liliana Vanessa Castro Pereira"));
ok("los que si tienen fila no se listan", !perdidos.includes("Daymir Gabriela Rojas Ceballos"));

// ---------------------------------------------------------------------------
// 8. Login automático (segunda fuente): cuenta igual y saca de "sin login".
// ---------------------------------------------------------------------------
const CON_AUTO = [...EQUIPO, m("Auto Solo", true, 0, false, true)];
const resumenAuto = construirLoginHoy(CON_AUTO);
eq("login automático sube conLogin", resumenAuto.conLogin, 5);
eq("login automático saca de sinLogin", resumenAuto.sinLogin, 1);
eq("login automático no altera la meta", resumenAuto.conMeta, 2);
eq("login automático suma un evaluado", resumenAuto.evaluados, 6);

// ---------------------------------------------------------------------------
// 9. Día operativo: 8:01 pm -> 8:00 pm de Venezuela (UTC-4).
//    El chequeo automático, los check-ins y el panel tienen que usar la MISMA
//    etiqueta; si se desalinean, a las 8:05 pm el panel diría "sin login" con
//    el equipo entero trabajando.
// ---------------------------------------------------------------------------
eq("9:00 am VE es el día calendario", claveDiaOperativo(new Date("2026-12-01T13:00:00Z")), "2026-12-01");
eq("7:59 pm VE sigue siendo el mismo día", claveDiaOperativo(new Date("2026-12-01T23:59:00Z")), "2026-12-01");
eq("8:00 pm VE todavía es el mismo día", claveDiaOperativo(new Date("2026-12-02T00:00:00Z")), "2026-12-01");
eq("8:01 pm VE ya es el día siguiente", claveDiaOperativo(new Date("2026-12-02T00:01:00Z")), "2026-12-02");

console.log(fallos === 0 ? "\nTodo OK" : `\n${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);