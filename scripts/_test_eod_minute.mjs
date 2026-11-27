/**
 * Verifica los cortes de fecha y la clasificacion de sesiones del Worker EoD
 * sin tocar Minute ni Supabase. Ejecuta:
 *
 *   node scripts/_test_eod_minute.mjs
 */
import { fileURLToPath, pathToFileURL } from "url";

const WORKER = pathToFileURL(
  fileURLToPath(new URL("../functions/aitrainer/eod/api/[[path]].js", import.meta.url)),
).href;

const { dayWindow, weekWindow, monthWindow, summarize, sessionReviewState } = await import(WORKER);

let fallos = 0;
const ok = (nombre, cond, extra) => {
  if (cond) {
    console.log("OK   " + nombre);
  } else {
    fallos++;
    console.error("FALLO " + nombre + (extra ? " -> " + JSON.stringify(extra) : ""));
  }
};
const iso = (d) => d.toISOString();

// --- Dia calendario de Venezuela -------------------------------------------
// 2026-11-27T00:45Z = 2026-11-26 20:45 en Caracas. Antes este checkout abria
// una ventana nueva (20:01) y borraba la jornada: el bug de "0.0 h hoy".
const noche = dayWindow(new Date("2026-11-27T00:45:00Z"));
ok("dia a las 8:45 pm VE = 26 nov completo", iso(noche.start) === "2026-11-26T04:00:00.000Z" && iso(noche.end) === "2026-11-27T04:00:00.000Z", {
  start: iso(noche.start),
  end: iso(noche.end),
});

const manana = dayWindow(new Date("2026-11-26T15:00:00Z"));
ok("dia a las 11:00 am VE = 26 nov", iso(manana.start) === "2026-11-26T04:00:00.000Z" && iso(manana.end) === "2026-11-27T04:00:00.000Z", {
  start: iso(manana.start),
  end: iso(manana.end),
});

// --- Mes calendario ---------------------------------------------------------
const mes = monthWindow(new Date("2026-11-27T00:45:00Z"));
ok("mes de noviembre en VE", iso(mes.start) === "2026-11-01T04:00:00.000Z" && iso(mes.end) === "2026-12-01T04:00:00.000Z", {
  start: iso(mes.start),
  end: iso(mes.end),
});

// --- Semana domingo 8:01 pm ------------------------------------------------
const semana = weekWindow(new Date("2026-11-26T15:00:00Z")); // jueves 11:00 VE
ok("semana arranca domingo 22 a las 8:01 pm VE", iso(semana.start) === "2026-11-23T00:01:00.000Z" && iso(semana.end) === "2026-11-30T00:01:00.000Z", {
  start: iso(semana.start),
  end: iso(semana.end),
});

// --- Clasificacion de revision --------------------------------------------
ok("reviewStatus accepted = aprobado", sessionReviewState({ reviewStatus: "accepted" }) === "approved");
ok("reviewStatus flagged = rechazado", sessionReviewState({ reviewStatus: "flagged" }) === "rejected");
ok("flag.flaggedVideoCount > 0 = rechazado", sessionReviewState({ flag: { flaggedVideoCount: 2 } }) === "rejected");
ok("flag.flaggedVideoCount = 0 = pendiente", sessionReviewState({ flag: { flaggedVideoCount: 0 } }) === "pending");
ok("flag.reasons = rechazado", sessionReviewState({ flag: { reasons: [{ key: "x" }] } }) === "rejected");

// --- Agregacion ------------------------------------------------------------
const start = new Date("2026-11-20T04:00:00Z");
const end = new Date("2026-11-21T04:00:00Z");
const sessions = [
  {
    sessionId: "rechazada",
    totalDurationMs: 3600000, // 60 min
    fileCount: 2,
    recordedAt: "2026-11-20T14:00:00Z",
    taskId: "t1",
    flag: { flaggedVideoCount: 1 },
  },
  {
    sessionId: "pendiente",
    totalDurationMs: 1800000, // 30 min
    fileCount: 1,
    recordedAt: "2026-11-20T16:00:00Z",
    taskId: "t1",
    flag: { flaggedVideoCount: 0 },
  },
  {
    sessionId: "fuera",
    totalDurationMs: 6000000,
    fileCount: 5,
    recordedAt: "2026-11-19T14:00:00Z",
    flag: null,
  },
];
const agg = summarize(sessions, start, end);
ok("minutos del dia = 90", Math.round(agg.minutes) === 90, agg);
ok("minutos rechazados = 60", Math.round(agg.rejectedMinutes) === 60, agg);
ok("minutos pendientes = 30", Math.round(agg.pendingMinutes) === 30, agg);
ok("1 sesion rechazada", agg.rejectedCount === 1, agg);
ok("3 videos (solo sesiones del dia)", agg.videos === 3, agg);
ok("1 tarea distinta", agg.tasks === 1, agg);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
