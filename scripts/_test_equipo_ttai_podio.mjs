// Pruebas de integración ligera para equipo_ttai + equipo_fieldmotion en @podio.
// Uso: node scripts/_test_equipo_ttai_podio.mjs
import { buildSync } from "esbuild";

const bundle = buildSync({
  stdin: {
    contents: `
      export { normalizarEmailAlias, mapearFuenteDaily } from "./aitrainer/podio/src/utils/fuentesHoras.ts";
      export { getHorasMes } from "./aitrainer/podio/src/utils/horas.ts";
      export { getPago } from "./aitrainer/podio/src/utils/neon.ts";
      export { mergeTierMembers } from "./aitrainer/podio/src/utils/tiers.ts";
      export { construirRachaDailyMap, construirDiasMesMap } from "./aitrainer/podio/src/utils/rachaDaily.ts";
      export { conciliarMes } from "./aitrainer/podio/src/utils/conciliacion.ts";
    `,
    resolveDir: process.cwd(),
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  logLevel: "silent",
}).outputFiles[0].text;

const m = await import("data:text/javascript;base64," + Buffer.from(bundle).toString("base64"));
const {
  normalizarEmailAlias,
  mapearFuenteDaily,
  getHorasMes,
  getPago,
  mergeTierMembers,
  construirRachaDailyMap,
  construirDiasMesMap,
  conciliarMes,
} = m;

let fallos = 0;
const ok = (label, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? " :: " + extra : ""}`);
};
const cerca = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-6;

// 1. normalizarEmailAlias
ok("gmail +tag se elimina", normalizarEmailAlias("User+Tag@Gmail.com") === "user@gmail.com");
ok("googlemail +tag -> gmail", normalizarEmailAlias("a+b@googlemail.com") === "a@gmail.com");
ok("dominio no-gmail intacto", normalizarEmailAlias("a+b@hotmail.com") === "a+b@hotmail.com");
ok("vacío -> ''", normalizarEmailAlias(null) === "");

// 2. mapearFuenteDaily
const members = [
  { nombre: "Grace Karen Millan Hernandez", email: null, emails: [] },
  { nombre: "Bleymer Jose Amador Perdomo", email: "bleymerjoseperdomo@gmail.com", emails: [] },
  { nombre: "Maria Del Valle Villegas De Torin", email: "serviciosprofesionalesv.a.ca@gmail.com", emails: ["villegas140577+torin@gmail.com"] },
  { nombre: "Katheryn Sabrina Linares Camargo", email: null, emails: ["katherynlinares2105@gmail.com"] },
  { nombre: "Persona Uno", email: "compartido+uno@gmail.com", emails: [] },
  { nombre: "Persona Dos", email: "compartido+dos@gmail.com", emails: [] },
];

const rows = [
  // Match por nombre canónico aunque email=NULL en el roster
  { nombre: "Grace Karen Millan Hernandez", email: "baby-princess143018@hotmail.com", fecha: "2026-12-15", approved_hours: 2.4, pending_hours: 0, rejected_hours: 0, total_recordings: 5 },
  // Duplicado del mismo (email, fecha) -> ignorado
  { nombre: "Grace Karen Millan Hernandez", email: "baby-princess143018@hotmail.com", fecha: "2026-12-15", approved_hours: 2.4, pending_hours: 0, rejected_hours: 0, total_recordings: 5 },
  // Solo pending -> NO emite dailyRow, sí suma a totalesPorMes.pendientes
  { nombre: "Katheryn Sabrina Linares Camargo", email: "oficinadecobranzavelacredit@gmail.com", fecha: "2026-12-17", approved_hours: 0, pending_hours: 0.1807, rejected_hours: 0, total_recordings: 3 },
  // Match por Gmail +alias único cuando nombre=null
  { nombre: null, email: "villegas140577@gmail.com", fecha: "2026-12-16", approved_hours: 1.5, pending_hours: 0.5, rejected_hours: 0.1, total_recordings: 4 },
  // Colisión de Gmail +alias entre dos miembros distintos -> NO asignar
  { nombre: null, email: "compartido+tres@gmail.com", fecha: "2026-12-16", approved_hours: 3.0, pending_hours: 0, rejected_hours: 0, total_recordings: 2 },
  // Nombre explícito gana frente a +alias de otra persona
  { nombre: "Persona Uno", email: "bleymerjoseperdomo+otro@gmail.com", fecha: "2026-12-16", approved_hours: 0.5, pending_hours: 0, rejected_hours: 0, total_recordings: 1 },
];

const mapped = mapearFuenteDaily(members, rows, "equipo_ttai");
ok("solo filas con approved_hours > 0 emiten dailyRows (3)", mapped.dailyRows.length === 3, `len=${mapped.dailyRows.length}`);
ok("dailyRows llevan qc_efectivo = 0", mapped.dailyRows.every((r) => r.qc_efectivo === 0));
ok("colisión +alias queda en sinMatch", mapped.sinMatch.length === 1);

const dic = mapped.totalesPorMes.get("2026-12");
ok("Grace dedupe (2.4h, no 4.8h)", cerca(dic.get("grace karen millan hernandez").aprobadas, 2.4));
ok("Katheryn 0 aprobadas y 0.1807 pendientes", cerca(dic.get("katheryn sabrina linares camargo").aprobadas, 0) && cerca(dic.get("katheryn sabrina linares camargo").pendientes, 0.1807));
ok("María match por Gmail +alias único (1.5h)", cerca(dic.get("maria del valle villegas de torin").aprobadas, 1.5));
ok("nombre explícito prevalece sobre +alias (Persona Uno)", cerca(dic.get("persona uno").aprobadas, 0.5) && !dic.has("bleymer jose amador perdomo"));

// 3. getHorasMes y getPago en tiers 0, 1 y 2
const graceT0 = {
  tier: 0,
  tierBase: 0,
  horas_aprobadas: "99",
  prev_month: null,
  racha: { mesConDatos: true, horasMesAprobadas: 11.4, enRacha: false },
  horasTtai: 3.1527,
  horasFieldmotion: 0.5,
  horasTier2Api: 0,
};
ok("Tier 0 suma EL + TTAI + FM", cerca(getHorasMes(graceT0), 15.0527), `${getHorasMes(graceT0)}`);
ok("Tier 0 paga tarifa plana $2.00/h", cerca(getPago(graceT0).pagoTotal, 15.0527 * 2));

const t0SinMes = {
  tier: 0,
  tierBase: 0,
  horas_aprobadas: "50",
  prev_month: null,
  racha: { mesConDatos: false, horasMesAprobadas: null, enRacha: false },
  horasTtai: 2.3889,
  horasFieldmotion: 0,
};
ok("Tier 0 sin fila mensual NO arrastra acumulado legacy", cerca(getHorasMes(t0SinMes), 2.3889), `${getHorasMes(t0SinMes)}`);

const katherynT1 = {
  tier: 1,
  tierBase: 1,
  horas_aprobadas: "0.1",
  prev_month: null,
  racha: { mesConDatos: true, horasMesAprobadas: 0.7, enRacha: false },
  horasTtai: 1.2,
  horasFieldmotion: 0.3,
  horasTier2Api: 0.5,
};
ok("Tier 1 suma todas las fuentes", cerca(getHorasMes(katherynT1), 2.7), `${getHorasMes(katherynT1)}`);
ok("Tier 1 getPago con ajuste suma una sola vez", cerca(getPago({ ...katherynT1, ajusteManual: { ajuste_manual_monto: 1, ajuste_manual_dolares: 0 } }).horas, 3.7));

const mariaT2 = {
  tier: 2,
  tierBase: 2,
  horas_aprobadas: "120",
  prev_month: null,
  racha: { mesConDatos: true, horasMesAprobadas: 4.8, enRacha: false },
  horasTtai: 2.0,
  horasFieldmotion: 1.5,
  horasTier2Api: 0,
  ajusteManual: null,
};
ok("Tier 2 (María) suma EL + TTAI + FM = 8.3h", cerca(getHorasMes(mariaT2), 8.3), `${getHorasMes(mariaT2)}`);
ok("Tier 2 (María) con 0 TTAI/FM = 4.8h", cerca(getHorasMes({ ...mariaT2, horasTtai: 0, horasFieldmotion: 0 }), 4.8));

// 4. mergeTierMembers no pisa Tier 0 con esTier2Forzado
const merged = mergeTierMembers([
  { nombre: "Maite Lorena Chacon Macias", tier: 0, horas_aprobadas: null, no_aprobadas: null, supervisor: null, flag: null },
  { nombre: "Maria Del Valle Villegas De Torin", tier: 1, horas_aprobadas: "4.8", no_aprobadas: null, supervisor: null, flag: null },
]);
const maite = merged.find((x) => x.nombre.includes("Maite"));
const maria = merged.find((x) => x.nombre.includes("Maria"));
ok("mergeTierMembers conserva Tier 0 de Maite", maite?.tier === 0, `tier=${maite?.tier}`);
ok("mergeTierMembers mantiene Tier 2 forzado en Tier 1 (María)", maria?.tier === 2, `tier=${maria?.tier}`);

// 5. construirRachaDailyMap + construirDiasMesMap + conciliarMes
const ahora = new Date("2026-12-17T16:00:00Z"); // jueves 12:00 Caracas
const agenteT1 = { nombre: "Agente Prueba", tier: 1, horas_aprobadas: null, no_aprobadas: null, supervisor: null, flag: null };
const baseDia = {
  qc_ultima_fecha: null,
  ventana_14d_calculada: null,
  dias_produccion_14d: null,
  mediana_activa_dia: null,
  mediana_equipo_dia: null,
  total_equipo_dia: null,
  rank_dia: null,
  es_provisional: false,
};
const dailyFilas = [
  { ...baseDia, nombre: "Agente Prueba", fecha: "2026-12-16", horas_del_dia: 2.0, horas_aprobadas_dia: 2.0, qc_efectivo: 0, fuente: "empowerlink_ranking" },
  { ...baseDia, nombre: "Agente Prueba", fecha: "2026-12-16", horas_del_dia: 1.0, horas_aprobadas_dia: 1.0, qc_efectivo: 0, fuente: "equipo_ttai", email: "x@gmail.com" },
  { ...baseDia, nombre: "Agente Prueba", fecha: "2026-12-16", horas_del_dia: 0.5, horas_aprobadas_dia: 0.5, qc_efectivo: 0, fuente: "equipo_fieldmotion", email: "x@gmail.com" },
  { ...baseDia, nombre: "Agente Prueba", fecha: "2026-12-16", horas_del_dia: 0.25, horas_aprobadas_dia: 0.25, qc_efectivo: 0, fuente: "tier_2", email: "x@gmail.com" },
  // Duplicado exacto en equipo_ttai -> ignorado
  { ...baseDia, nombre: "Agente Prueba", fecha: "2026-12-16", horas_del_dia: 1.0, horas_aprobadas_dia: 1.0, qc_efectivo: 0, fuente: "equipo_ttai", email: "x@gmail.com" },
];
const mesFilas = [
  { nombre: "Agente Prueba", horas_mes: 2.0, horas_qc: 0, horas_aprobadas_mes: 2.0, dias_produccion: 1, cobertura_desde: "2026-12-01", dias_cubiertos: 17, mes_cubierto: true, verificado: true },
];
const rachaMap = construirRachaDailyMap([agenteT1], dailyFilas, mesFilas, [], new Map(), ahora);
const racha = rachaMap.get("Agente Prueba");
ok("Tier 1 con fuente empowerlink_ranking NO se pierde y suma las 4 fuentes (3.75h)", cerca(racha?.horasSemana, 3.75), `horasSemana=${racha?.horasSemana}`);

const diasMes = construirDiasMesMap([agenteT1], dailyFilas, "2026-12").get("Agente Prueba");
const dia16 = diasMes.find((d) => d.fecha === "2026-12-16");
ok("DiaMes separa t1 (2.0h) y externas t2 (1.75h)", cerca(dia16?.t1Aprobadas, 2.0) && cerca(dia16?.t2Aprobadas, 1.75), JSON.stringify({ t1: dia16?.t1Aprobadas, t2: dia16?.t2Aprobadas }));

const conc = conciliarMes({
  mes: "2026-12",
  hoy: "2026-12-17",
  dias: diasMes,
  eod: [{ fecha: "2026-12-16", validas: 3.0 }],
  desdeProvisional: "2026-12-13",
  t1AprobadoMes: 2.0,
  meta: 100,
});
ok("conciliarMes compara EoD (3.0) solo contra t1 (2.0) -> porSincronizar = 1.0 y confirmado = 3.75", cerca(conc.porSincronizar, 1.0) && cerca(conc.confirmado, 3.75), JSON.stringify({ porSincronizar: conc.porSincronizar, confirmado: conc.confirmado }));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLO(S)`);
process.exit(fallos === 0 ? 0 : 1);
