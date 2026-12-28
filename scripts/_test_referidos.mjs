/**
 * Prueba la regla UNITARIA de vinculación de referidos
 * (aitrainer/podio/src/utils/referidoMatch.js), usada por el panel
 * (referrals.ts) y la nómina (podioPayout.js).
 *
 * Casos reales de producción (2026-12):
 *   - "AMARILIS CAROLINA VALERA PEREZ" (registro) ->
 *     "Amarilis Carolina Valera Valera Perez" (ficha): el nombre del registro
 *     falta un "Valera". Tokenset containment debe vincular.
 *   - Deborah: dos fichas contenidas -> NO vincular (ambiguo).
 *   - Nombre exacto, email y recruit_id deben ganar sobre tokenset.
 *
 * Ejecutar:  node scripts/_test_referidos.mjs
 */
import assert from "node:assert/strict";
import { buildSync } from "esbuild";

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

const { vincularReferido } = await cargar(
  "./aitrainer/podio/src/utils/referidoMatch.js"
);
const { computeReferralStats } = await cargar(
  "./aitrainer/podio/src/utils/referrals.ts"
);

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const ficha = (nombre, extra = {}) => ({
  nombre,
  horas_aprobadas: null,
  prev_month: null,
  tier: 1,
  ...extra,
});

test("containment: registro abreviado vincula con la ficha completa (caso Amarilis)", () => {
  const members = [
    ficha("Amarilis Carolina Valera Valera Perez", { racha: { horasMesAprobadas: 55.3, mesConDatos: true } }),
    ficha("Otra Amarilis", { racha: { horasMesAprobadas: 0, mesConDatos: true } }),
  ];
  // El caso real: registro sin el "Valera" duplicado.
  const recruit = {
    id: "r1",
    full_name: "AMARILIS CAROLINA VALERA PEREZ",
    refer_id: "ref1",
    email: "amariliscarovalera@gmail.com",
  };
  const match = vincularReferido(recruit, members);
  assert.ok(match, "debe vincular");
  assert.equal(match.nombre, "Amarilis Carolina Valera Valera Perez");
});

test("nombre exacto tiene prioridad y no se confunde con tokenset", () => {
  const members = [
    ficha("Luis Diaz"),
    ficha("Luis Jose Diaz"),
  ];
  const recruit = { id: "r2", full_name: "Luis Diaz", refer_id: "ref2" };
  const match = vincularReferido(recruit, members);
  assert.equal(match?.nombre, "Luis Diaz");
});

test("recruit_id (FK) es el cruce más fijo y manda", () => {
  const members = [
    ficha("Amarilis Carolina Valera Valera Perez", { recruit_id: "uuid-ficha" }),
    ficha("Amarilis Carolina Valera Perez", { recruit_id: "uuid-otro" }),
  ];
  const recruit = { id: "uuid-ficha", full_name: "Amarilis cualquier nombre", refer_id: "ref3" };
  const match = vincularReferido(recruit, members);
  assert.equal(match?.nombre, "Amarilis Carolina Valera Valera Perez");
});

test("email exacto vincula cuando el nombre no coincide", () => {
  const members = [
    ficha("Amarilis Carolina Valera Valera Perez", { email: "amariliscarovalera@gmail.com" }),
    ficha("Otra Amarilis"),
  ];
  const recruit = {
    id: "r4",
    full_name: "AMARILIS CAROLINA VALERA PEREZ",
    refer_id: "ref4",
    email: "amariliscarovalera@gmail.com",
  };
  const match = vincularReferido(recruit, members);
  assert.equal(match?.nombre, "Amarilis Carolina Valera Valera Perez");
});

test("coincidencia ambigua (dos candidatos) NO vincula", () => {
  const members = [
    ficha("Deborah Ojeda Peña"),
    ficha("Deborah Stefany Ojeda Peña"),
  ];
  const recruit = { id: "r5", full_name: "DEBORAH STEFANY YAIRET OJEDA PEÑA", refer_id: "ref5" };
  assert.equal(vincularReferido(recruit, members), null);
});

test("tokenset no une por primer token distinto", () => {
  const members = [ficha("Maria Valera"), ficha("Maria Ledezma")];
  const recruit = { id: "r6", full_name: "Ana Valera", refer_id: "ref6" };
  assert.equal(vincularReferido(recruit, members), null);
});

test("sin miembros -> null", () => {
  const recruit = { id: "r7", full_name: "Cualquiera", refer_id: "ref7" };
  assert.equal(vincularReferido(recruit, []), null);
});

test("computeReferralStats: Florimelda cobra el bono de Amarilis (55.3h)", () => {
  const recruits = [
    { id: "flori", full_name: "Florimelda Sánchez Sánchez", refer_id: null },
    { id: "amarilis-reg", full_name: "AMARILIS CAROLINA VALERA PEREZ", refer_id: "flori" },
  ];
  const members = [
    ficha("Florimelda Sánchez Sánchez"),
    ficha("Amarilis Carolina Valera Valera Perez", {
      tier: 2,
      racha: { horasMesAprobadas: 55.3, mesConDatos: true },
    }),
  ];
  const stats = computeReferralStats(recruits, members);
  const flori = stats.find((s) => s.referrerId === "flori");
  assert.ok(flori, "Florimelda debe tener stats de referidos");
  assert.equal(flori.totalReferidos, 1);
  assert.equal(flori.referidosCalificados, 1);
  assert.equal(flori.horasCalificadas, 55.3);
  assert.equal(flori.bonusTotal, 11.06); // 55.3 * 0.2
});

test("computeReferralStats: referido sin match cuenta en el total con 0h", () => {
  const recruits = [
    { id: "flori", full_name: "Florimelda Sánchez Sánchez", refer_id: null },
    { id: "desc", full_name: "NO ESTOY EN EL ROSTER", refer_id: "flori" },
  ];
  const members = [ficha("Florimelda Sánchez Sánchez")];
  const stats = computeReferralStats(recruits, members);
  const flori = stats.find((s) => s.referrerId === "flori");
  assert.equal(flori.totalReferidos, 1);
  assert.equal(flori.referidosCalificados, 0);
  assert.equal(flori.horasCalificadas, 0);
  assert.equal(flori.bonusTotal, 0);
});

console.log(`\n${passed} tests OK`);
