/**
 * Prueba de la nómina del Apps Script (aitrainer/podio/code.gs) con Tier 0:
 *   - calcPago(horas, enRacha, 0) = tarifa plana $2.00/h (sin racha ni extra),
 *   - Tier 0 (roster 0) suma las horas aceptadas de TTAI New Codes del mes,
 *   - Tier 1 / Tier 2 no cambian,
 *   - un tier efectivo 0 sobre roster Tier 2 cobra a $2.00/h pero conserva
 *     la rama de horas del roster (espejo de utils/horas.ts del Podio).
 *
 *   node scripts/_test_podio_nomina_code_gs.mjs
 */
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import vm from "vm";

const GS = fileURLToPath(new URL("../aitrainer/podio/code.gs", import.meta.url));
const src = readFileSync(GS, "utf8");

const ctx = {
  console,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  UrlFetchApp: {},
  SpreadsheetApp: {},
  ScriptApp: {},
};
vm.createContext(ctx);
vm.runInContext(src, ctx);
const { calcPago, calculateNomina, getHorasMes } = ctx;

let fallos = 0;
const ok = (nombre, cond, extra) => {
  if (cond) console.log("OK   " + nombre);
  else {
    fallos++;
    console.error("FALLO " + nombre + (extra !== undefined ? " -> " + JSON.stringify(extra) : ""));
  }
};

/* ---------- calcPago ---------- */
const p0 = calcPago(10, true, 0);
ok(
  "calcPago Tier 0: tarifa plana $2.00/h",
  p0.pagoTotal === 20 && p0.tarifaEfectiva === 2 && p0.tier === 0 && p0.tarifaBase === 2.0,
  p0,
);
ok(
  "calcPago Tier 0: sin meta ni excedente",
  p0.metaAlcanzada === false && p0.tarifaExcedente === 0 && p0.pagoExcedente === 0 && p0.horasExcedente === 0,
  p0,
);
const p0b = calcPago(130, true, 0);
ok("calcPago Tier 0: 130h = $260 (sin tramo extra)", p0b.pagoTotal === 260, p0b);

const p1 = calcPago(100, true, 1);
ok("calcPago Tier 1: 100h en racha = $250", p1.pagoTotal === 250, p1);
const p1b = calcPago(110, false, 1);
ok("calcPago Tier 1: 110h = 100×2.50 + 10×3.33", Math.abs(p1b.pagoTotal - (250 + 10 * 3.33)) < 1e-9, p1b);
const p2 = calcPago(60, false, 2);
ok("calcPago Tier 2: 60h = $150", p2.pagoTotal === 150, p2);

/* ---------- getHorasMes ---------- */
const mapMes = new Map([["Ana T0", { nombre: "Ana T0", horas_mes: 6, mes_cubierto: true }]]);
ok(
  "getHorasMes Tier 0: normales del mes + New Codes",
  getHorasMes({ nombre: "Ana T0", tier: 0, horas_aprobadas: "99" }, mapMes, new Map(), 4) === 10,
);
ok(
  "getHorasMes Tier 0 sin fila del mes: acumulado − prev + New Codes",
  getHorasMes({ nombre: "Sin Fila", tier: 0, horas_aprobadas: "12", prev_month: "5" }, new Map(), new Map(), 2) === 9,
);
ok(
  "getHorasMes Tier 1 no suma New Codes",
  getHorasMes({ nombre: "Beto", tier: 1, horas_aprobadas: "20" }, new Map(), new Map(), 9) === 20,
);
ok(
  "getHorasMes Tier 2 no suma New Codes",
  getHorasMes({ nombre: "Car", tier: 2, horas_aprobadas: "30" }, new Map(), new Map(), 9) === 30,
);

/* ---------- calculateNomina ---------- */
const members = [
  { nombre: "Ana T0", tier: 0, horas_aprobadas: "5", prev_month: null, email: "a@x.com" },
  { nombre: "Beto T1", tier: 1, horas_aprobadas: "20", prev_month: null, email: "b@x.com" },
  { nombre: "Maite T0", tier: 2, horas_aprobadas: "10", prev_month: null, email: "m@x.com" },
];
const monthly = [
  { nombre: "Ana T0", horas_mes: 6, mes_cubierto: true },
  { nombre: "Beto T1", horas_mes: 30, mes_cubierto: true },
  { nombre: "Maite T0", horas_mes: 12, mes_cubierto: true },
];
const tierEfectivo = new Map([
  ["ana t0", { nombre: "Ana T0", tier: 0, rango: "base" }],
  ["beto t1", { nombre: "Beto T1", tier: 1, rango: "base" }],
  ["maite t0", { nombre: "Maite T0", tier: 0, rango: "base" }],
]);
const newCodes = new Map([
  ["ana t0", 4],
  ["beto t1", 9],
  ["maite t0", 3],
]);
const nomina = calculateNomina(members, monthly, [], tierEfectivo, newCodes);
const ana = nomina.find((x) => x.nombreCompleto === "Ana T0");
const beto = nomina.find((x) => x.nombreCompleto === "Beto T1");
const maite = nomina.find((x) => x.nombreCompleto === "Maite T0");

ok(
  "Ana T0: horas 6+4=10, pago $20, tier 'Tier 0'",
  ana && ana.horasMes === 10 && ana.amountToBePaid === 20 && ana.tier === "Tier 0" && ana.tierRoster === "Tier 0",
  ana,
);
ok(
  "Beto T1: horas 30 (sin New Codes), pago $60",
  beto && beto.horasMes === 30 && beto.amountToBePaid === 60 && beto.tier === "Tier 1",
  beto,
);
ok(
  "Maite (roster T2, tier efectivo 0): horas 12 de la rama roster y tarifa plana $24",
  maite && maite.horasMes === 12 && maite.amountToBePaid === 24 && maite.tier === "Tier 0" && maite.tierRoster === "Tier 2",
  maite,
);

/* ---------- fuente: fetchNewCodesMes con la RPC ---------- */
ok(
  "code.gs lee get_podio_new_codes_mes con p_mes",
  src.includes("get_podio_new_codes_mes") && src.includes("p_mes: mes"),
);
ok(
  "Tier 0 del roster no se cae a Tier 1 (`member.tier || 1` solo en comentario)",
  !src.includes("const tierRoster = member.tier || 1") && src.includes("const tierRoster = member.tier != null ? Number(member.tier) : 1"),
);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
