/**
 * Banco de pruebas de la ventana operativa del login automático de Minute.
 *
 * Por que existe: un error de una hora en esta ventana marca a todo el equipo
 * como "sin login" (o lo salva cuando no trabajó). La regla es la misma del
 * informe: día anterior 8:01 pm -> día en curso 8:00 pm, hora de Venezuela
 * (UTC-4, sin horario de verano).
 *
 * Se empaqueta con esbuild porque el archivo es un Pages Function ESM y Node
 * lo trataría como CommonJS.
 *
 * Uso: node scripts/_test_minute_login_window.mjs
 */
import { buildSync } from "esbuild";

const salida = buildSync({
  entryPoints: ["functions/aitrainer/login/api/[[path]].js"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const mod = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);

const { operatingDay, summarizeSessions, sessionTimestamp } = mod;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};
const eq = (nombre, a, b) =>
  ok(nombre, JSON.stringify(a) === JSON.stringify(b), `esperado ${JSON.stringify(b)}, obtenido ${JSON.stringify(a)}`);

// ---------------------------------------------------------------------------
// 1. Etiqueta del día: antes de las 8:01 pm es el día calendario.
// ---------------------------------------------------------------------------
const manana = operatingDay(new Date("2026-12-01T13:00:00Z")); // 9:00 am VE
eq("9:00 am VE -> fecha de hoy", manana.fecha, "2026-12-01");
eq(
  "9:00 am VE -> ventana abre ayer 20:01 VE",
  manana.start.toISOString(),
  "2026-12-01T00:01:00.000Z"
);
eq(
  "9:00 am VE -> ventana cierra hoy 20:01 VE",
  manana.end.toISOString(),
  "2026-12-02T00:01:00.000Z"
);

// ---------------------------------------------------------------------------
// 2. El corte exacto: 8:00 pm todavía es hoy; 8:01 pm ya es mañana.
// ---------------------------------------------------------------------------
eq(
  "8:00 pm VE sigue en el día en curso",
  operatingDay(new Date("2026-12-02T00:00:00Z")).fecha,
  "2026-12-01"
);
const noche = operatingDay(new Date("2026-12-02T00:01:00Z")); // 8:01 pm VE
eq("8:01 pm VE ya es el día siguiente", noche.fecha, "2026-12-02");
eq(
  "8:01 pm VE -> ventana abre hoy 20:01 VE",
  noche.start.toISOString(),
  "2026-12-02T00:01:00.000Z"
);
eq(
  "8:01 pm VE -> ventana cierra mañana 20:01 VE",
  noche.end.toISOString(),
  "2026-12-03T00:01:00.000Z"
);

// ---------------------------------------------------------------------------
// 3. Agregado de sesiones: solo la ventana, y exactamente 1 minuto cuenta.
// ---------------------------------------------------------------------------
const win = operatingDay(new Date("2026-12-01T13:00:00Z")); // 00:01Z .. 00:01Z
const sesiones = [
  // justo en el borde de apertura (incluido)
  { recordedAt: "2026-12-01T00:01:00Z", totalDurationMs: 60000, fileCount: 1 },
  // dentro
  { recordedAt: "2026-12-01T18:00:00Z", totalDurationMs: 120000, fileCount: 2 },
  // justo en el borde de cierre (excluido: ya es el día siguiente)
  { recordedAt: "2026-12-02T00:01:00Z", totalDurationMs: 999999, fileCount: 9 },
  // antes de la ventana
  { recordedAt: "2026-11-30T23:00:00Z", totalDurationMs: 600000, fileCount: 5 },
  // sin fecha: no se inventa
  { totalDurationMs: 600000, fileCount: 5 },
];

const agg = summarizeSessions(sesiones, win.startMs, win.endMs);
eq("cuenta solo las sesiones de la ventana", agg.sesiones, 2);
eq("suma solo los minutos de la ventana", agg.minutos, 3);
eq("suma solo los videos de la ventana", agg.videos, 3);
ok("1 minuto exacto alcanza para marcar login", agg.minutos >= 1);

eq(
  "una sesión sola (aunque dure 0) cuenta como login",
  summarizeSessions([{ recordedAt: "2026-12-01T12:00:00Z", totalDurationMs: 0 }], win.startMs, win.endMs).sesiones,
  1
);
eq(
  "sesión fuera de la ventana -> cero",
  summarizeSessions([{ recordedAt: "2026-11-30T12:00:00Z", totalDurationMs: 600000 }], win.startMs, win.endMs),
  { minutos: 0, sesiones: 0, videos: 0 }
);

// ---------------------------------------------------------------------------
// 4. Formatos de fecha que devuelve Minute.
// ---------------------------------------------------------------------------
ok("recordedAt ISO parsea", sessionTimestamp({ recordedAt: "2026-12-01T12:00:00Z" }) !== null);
ok("uploadedAt sirve de respaldo", sessionTimestamp({ uploadedAt: "2026-12-01T12:00:00Z" }) !== null);
ok("sin fecha -> null", sessionTimestamp({ totalDurationMs: 1 }) === null);
ok("fecha basura -> null", sessionTimestamp({ recordedAt: "no-es-fecha" }) === null);

console.log(fallos === 0 ? "\nTodo OK" : `\n${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);
