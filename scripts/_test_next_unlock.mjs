// Tests del PRÓXIMO DESBLOQUEO de tarifa (getNextUnlock) — la fuente única
// que alimenta la barra "Siguiente tarifa" del AgentProgressHero.
//
// Contrato (decisión 2026-12-13):
//   Tier 2: tramos 51h ($2.50) → 81h ($3.00) → 101h ($3.50); al llegar al
//           último tramo nextAt = null (nivel máximo).
//   Tier 1: meta 100h ($2.50) y luego $3.33/h por hora adicional; con 100h+
//           nextAt = null (meta alcanzada).
//   Tier 0: sin tramos (nextAt = null siempre).
//   Legacy (meses < 2026-12): cortes 51/81 con la tabla vieja.
//
// Si alguien cambia los umbrales sin actualizar la UI, o rompe la escalera,
// falla acá y no en la ficha del agente.
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `
      export { getNextUnlock } from "./aitrainer/podio/src/utils/neon.ts";
      export { getTarifaTier2, TARIFA_RACHA, TARIFA_EXCEDENTE } from "./aitrainer/podio/src/utils/tarifas.ts";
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

const { getNextUnlock, getTarifaTier2, TARIFA_RACHA, TARIFA_EXCEDENTE } = await import(
  `data:text/javascript;base64,${Buffer.from(salida).toString("base64")}`
);

let failed = 0;
const check = (ok, msg, extra = "") => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}${extra ? ` :: ${extra}` : ""}`);
  if (!ok) failed++;
};
const cerca = (a, b) => Math.abs(Number(a) - b) < 0.005;

// --- Tier 2 (tabla nueva, dic-2026+) --------------------------------------
let u = getNextUnlock(25, false, 2, "2026-12");
check(u.nextAt === 51 && cerca(u.nextRate, 2.5) && cerca(u.faltan, 26), "T2 25h → 51h / $2.50 / faltan 26", JSON.stringify(u));

u = getNextUnlock(50, false, 2, "2026-12");
check(u.nextAt === 51 && cerca(u.faltan, 1), "T2 50h → faltan 1h para 51h", JSON.stringify(u));

u = getNextUnlock(51, false, 2, "2026-12");
check(u.nextAt === 81 && cerca(u.nextRate, 3.0) && cerca(u.faltan, 30), "T2 51h → 81h / $3.00 / faltan 30", JSON.stringify(u));

u = getNextUnlock(80, false, 2, "2026-12");
check(u.nextAt === 81 && cerca(u.faltan, 1), "T2 80h → faltan 1h para 81h", JSON.stringify(u));

u = getNextUnlock(81, false, 2, "2026-12");
check(u.nextAt === 101 && cerca(u.nextRate, 3.5) && cerca(u.faltan, 20), "T2 81h → 101h / $3.50 / faltan 20", JSON.stringify(u));

u = getNextUnlock(100, false, 2, "2026-12");
check(u.nextAt === 101 && cerca(u.faltan, 1), "T2 100h → faltan 1h para 101h", JSON.stringify(u));

u = getNextUnlock(101, false, 2, "2026-12");
check(u.nextAt === null, "T2 101h → nivel máximo (nextAt null)", JSON.stringify(u));

u = getNextUnlock(0, false, 2, "2026-12");
check(u.nextAt === 51 && cerca(u.faltan, 51), "T2 0h → primer desbloqueo a 51h", JSON.stringify(u));

// La tarifa que promete la UI es SIEMPRE la tarifa legal del tramo destino.
for (const h of [0, 25, 50, 51, 70, 80, 81, 95, 100]) {
  u = getNextUnlock(h, false, 2, "2026-12");
  check(
    u.nextAt != null && cerca(u.nextRate, getTarifaTier2(u.nextAt, "2026-12")),
    `T2 ${h}h: nextRate coincide con getTarifaTier2(${u.nextAt})`
  );
}

// --- Tier 2 legacy (meses < 2026-12: cortes 51/81, 3 tramos → 81h ya es $3.50)
u = getNextUnlock(60, false, 2, "2026-11");
check(u.nextAt === 81 && cerca(u.nextRate, 3.5) && cerca(u.faltan, 21), "T2 legacy 60h → 81h / $3.50 (3 tramos)", JSON.stringify(u));

u = getNextUnlock(81, false, 2, "2026-11");
check(u.nextAt === null, "T2 legacy 81h → máximo", JSON.stringify(u));

// --- Tier 1: meta 100h → $2.50 y $3.33/h de excedente ---------------------
u = getNextUnlock(25, false, 1, "2026-12");
check(u.nextAt === 100 && cerca(u.nextRate, TARIFA_RACHA) && cerca(u.faltan, 75), "T1 25h → 100h / $2.50 / faltan 75", JSON.stringify(u));

u = getNextUnlock(99.5, false, 1, "2026-12");
check(u.nextAt === 100 && cerca(u.faltan, 0.5), "T1 99.5h → faltan 0.5h para 100", JSON.stringify(u));

u = getNextUnlock(100, false, 1, "2026-12");
check(u.nextAt === null && cerca(u.nextRate, TARIFA_EXCEDENTE), "T1 100h → meta, nextRate = $3.33 extra", JSON.stringify(u));

u = getNextUnlock(150, false, 1, "2026-12");
check(u.nextAt === null, "T1 150h → meta alcanzada", JSON.stringify(u));

// --- Tier 0: sin tramos ----------------------------------------------------
u = getNextUnlock(50, false, 0, "2026-12");
check(u.nextAt === null, "T0 → sin desbloqueos", JSON.stringify(u));

// --- Pago especial (override): el techo del trato corta la escalera ---------
const techo25 = { tramo1_tarifa: 2.5, tramo2_tarifa: 2.5 };
const techo30 = { tramo1_tarifa: 3.0, tramo2_tarifa: 3.0 };
const mixto = { tramo1_tarifa: 2.5, tramo2_tarifa: 3.5 };

// Francis dic-2026 (techo $2.50) con 40h: la subida a 51h SÍ existe
// (clamp 2.00 → 2.50), igual que para cualquier agente.
u = getNextUnlock(40, false, 2, "2026-12", techo25);
check(u.nextAt === 51 && cerca(u.nextRate, 2.5) && cerca(u.faltan, 11), "override 2.5 @40h → 51h / $2.50", JSON.stringify(u));

// Con 60h ya cobra el techo: ningún tramo siguiente lo supera → sin promesa.
u = getNextUnlock(60, false, 2, "2026-12", techo25);
check(u.nextAt === null, "override 2.5 @60h → sin más tramos (no promete $3.00)", JSON.stringify(u));

u = getNextUnlock(100, false, 2, "2026-12", techo25);
check(u.nextAt === null, "override 2.5 @100h → no promete $3.50", JSON.stringify(u));

// Techo $3.00: sube hasta 81h y ahí se detiene.
u = getNextUnlock(60, false, 2, "2026-12", techo30);
check(u.nextAt === 81 && cerca(u.nextRate, 3.0), "override 3.0 @60h → 81h / $3.00", JSON.stringify(u));

u = getNextUnlock(81, false, 2, "2026-12", techo30);
check(u.nextAt === null, "override 3.0 @81h → sin más tramos", JSON.stringify(u));

// Mixto (estilo Richard): sin promesa pública de tramos.
u = getNextUnlock(40, false, 2, "2026-12", mixto);
check(u.nextAt === null, "override mixto → sin escalera de tramos", JSON.stringify(u));

// Sin override la escalera base queda intacta.
u = getNextUnlock(40, false, 2, "2026-12");
check(u.nextAt === 51 && cerca(u.nextRate, 2.5), "sin override @40h → 51h / $2.50", JSON.stringify(u));

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);
