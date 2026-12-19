// Tests de la lógica PURA del panel de Finanzas del admin
// (portal-app/src/lib/finanzas.ts): pago de empresas ×$3, comisiones de
// supervisor exactamente como las ve su portal (0.30 residencial de la RPC /
// 0.70 comercial sobre asesores) y el total general.
//
// El pago de AGENTES no se testea acá: es el motor del podio (getPago),
// cubierto por _test_pago_override_tope.mjs.
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `export * from "./portal-app/src/lib/finanzas.ts";`,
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

const {
  TARIFA_EMPRESA,
  COMISION_RESIDENCIAL,
  COMISION_COMERCIAL,
  COMISION_RECLUTADOR_RESIDENCIAL,
  COMISION_RECLUTADOR_COMERCIAL,
  pagosPorEmpresa,
  pagosReclutadores,
  pagoSupervisor,
  sumarHorasAsesores,
  totalFinanzas,
  mesCaracas,
} = await import(`data:text/javascript;base64,${Buffer.from(salida).toString("base64")}`);

let failed = 0;
const check = (ok, msg, extra = "") => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}${extra ? ` :: ${extra}` : ""}`);
  if (!ok) failed++;
};
const cerca = (a, b) => Math.abs(Number(a) - b) < 0.005;

// --- Constantes: espejo de las apps fuente ------------------------------
check(TARIFA_EMPRESA === 3, "TARIFA_EMPRESA = $3/h (app empresas)");
check(COMISION_RESIDENCIAL === 0.3, "comisión residencial = $0.30/h (portal)");
check(COMISION_COMERCIAL === 0.7, "comisión comercial = $0.70/h (portal)");
check(COMISION_RECLUTADOR_RESIDENCIAL === 0.2, "comisión reclutador residencial = $0.20/h");
check(COMISION_RECLUTADOR_COMERCIAL === 0.5, "comisión reclutador comercial = $0.50/h");
check(/^\d{4}-\d{2}$/.test(mesCaracas()), "mesCaracas() = YYYY-MM", mesCaracas());

// --- Empresas: horas válidas × $3, agrupadas por empresa ----------------
const filasEod = [
  { empresa: "Claro", horas_validas: 10 },
  { empresa: "Claro", horas_validas: 5.5 },
  { empresa: "Movistar", horas_validas: 7 },
  { empresa: null, horas_validas: 2 }, // sin empresa → "Sin empresa"
  { empresa: "Claro", horas_validas: null }, // null no aporta
  { empresa: "  ", horas_validas: 3 }, // vacío → "Sin empresa"
];
const empresas = pagosPorEmpresa(filasEod);
const clar = empresas.find((e) => e.empresa === "Claro");
check(clar && cerca(clar.horas, 15.5) && cerca(clar.pago, 46.5),
  "Claro: 10 + 5.5 h × $3 = $46.50",
  JSON.stringify(clar));
const sin = empresas.find((e) => e.empresa === "Sin empresa");
check(sin && cerca(sin.horas, 5) && cerca(sin.pago, 15),
  "Sin empresa: 2 + 3 h × $3 = $15.00",
  JSON.stringify(sin));
check(empresas[0].empresa === "Claro", "ordenado de mayor a menor pago");
check(pagosPorEmpresa([]).length === 0, "sin filas → lista vacía");
check(cerca(pagosPorEmpresa([{ empresa: "X", horas_validas: 3.333 }])[0].pago, 10),
  "redondeo a centavos (3.333h × $3 = $10.00)",
  String(pagosPorEmpresa([{ empresa: "X", horas_validas: 3.333 }])[0].pago));

// --- Supervisores: igual que su portal ----------------------------------
const asesores = [
  { horas_mes: 40 },
  { horas_mes: 25.5 },
  { horas_mes: null },
  { horas_mes: undefined },
];
check(cerca(sumarHorasAsesores(asesores), 65.5), "Σ horas_mes asesores = 65.5", String(sumarHorasAsesores(asesores)));

// Caso real: RPC residencial 100h × $0.30 = $30; comercial 65.5 × $0.70 = $45.85.
const sup = pagoSupervisor({ resHoras: 100, resPago: 30, comHoras: sumarHorasAsesores(asesores) });
check(cerca(sup.resMonto, 30) && cerca(sup.comMonto, 45.85) && cerca(sup.total, 75.85),
  "supervisor: $30 + $45.85 = $75.85",
  JSON.stringify(sup));

// Residencial sin fila (0 h) y comercial 0 → todo en cero.
const supCero = pagoSupervisor({ resHoras: 0, resPago: 0, comHoras: 0 });
check(cerca(supCero.total, 0), "sin horas → $0.00");

// Residencial de la RPC ya viene redondeada: no se re-multiplica.
const supRpc = pagoSupervisor({ resHoras: 33.33, resPago: 10, comHoras: 0 });
check(cerca(supRpc.resMonto, 10), "el monto residencial es el de la RPC (no 33.33×0.30)",
  String(supRpc.resMonto));

// --- Reclutadores: agrupado por reclutador y suma de referidos ----------
const recl = pagosReclutadores([
  {
    recruiter_nombre: "David Sosa Mendez",
    referido_nombre: "Luis Adrián Barboza Gaviria",
    horas_residencial: "4.30",
    horas_comercial: "0.00",
    pago_residencial: "0.86",
    pago_comercial: "0.00",
    pago_total: "0.86",
  },
  {
    recruiter_nombre: "David Sosa Mendez",
    referido_nombre: "Otro Referido",
    horas_residencial: 10,
    horas_comercial: 2,
    pago_residencial: 2,
    pago_comercial: 1,
    pago_total: 3,
  },
]);
check(recl.length === 1 && recl[0].referidos.length === 2, "reclutadores agrupados por nombre");
check(cerca(recl[0].total, 3.86) && cerca(recl[0].resMonto, 2.86) && cerca(recl[0].comMonto, 1),
  "reclutador David: $2.86 + $1.00 = $3.86 (Adrián $0.86)", JSON.stringify(recl[0]));
check(pagosReclutadores([]).length === 0, "sin filas de reclutadores → lista vacía");

// --- Total general: agentes + supervisores + empresas (+ reclutadores) ---
const total = totalFinanzas(
  [{ total: 100 }, { total: 50.25 }], // agentes
  [{ total: 75.85 }], // supervisores
  [{ pago: 46.5 }, { pago: 15 }], // empresas
  recl // reclutadores (3.86)
);
check(cerca(total, 291.46), "total general = 150.25 + 75.85 + 61.50 + 3.86 = $291.46", String(total));
check(cerca(totalFinanzas([], [], []), 0), "sin datos → $0.00");

console.log(failed === 0 ? "\n✅ FINANZAS: todos los tests pasaron" : `\n❌ ${failed} test(s) fallaron`);
process.exit(failed === 0 ? 0 : 1);
