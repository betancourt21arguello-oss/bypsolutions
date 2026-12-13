// Banco de pruebas del motor de TIER EFECTIVO del mes.
//
// Uso: node scripts/_test_tier_estado.mjs
//
// Cubre utils/tierEstado.ts (espejo SQL: podio_transicion_tier en
// supabase/migrations/20261211000000_podio_tier_mes.sql — si cambian las
// reglas acá, cambiarlas allá):
//   · Tier 0 y mes sin datos → identidad (nunca se degrada a ciegas).
//   · T1: ≥101h → T2 base; con >115h también (primero T2, nunca Pro).
//   · T2 base: <101h → T1; ≥115h → Pro; 101–114.99 se mantiene.
//   · Pro: <101h → T1; ≥115h → Elite; 101–114.99 se mantiene.
//   · Elite: <101h → T1; ≥101h se mantiene.
//   · Umbrales inclusivos 101/115.
//   · resolverEstadoMes: fila de la BD del mes activo > caminar la ventana >
//     semilla del roster.
import { buildSync } from "esbuild";

const salida = buildSync({
  stdin: {
    contents: `
      export { proximoEstado, resolverEstadoMes, cierreMes, ventanaMeses,
               mesAnterior, estadoDeRoster, labelEstado, labelCortoEstado,
               VENTANA_MESES }
        from "./aitrainer/podio/src/utils/tierEstado.ts";
      export { UMBRAL_T2_PRO, META_T2_HORAS } from "./aitrainer/podio/src/utils/tarifas.ts";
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

const t = await import(
  "data:text/javascript;base64," + Buffer.from(salida).toString("base64")
);
const {
  proximoEstado,
  resolverEstadoMes,
  cierreMes,
  ventanaMeses,
  mesAnterior,
  estadoDeRoster,
  labelEstado,
  labelCortoEstado,
  VENTANA_MESES,
} = t;

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};
const igual = (e, tier, rango) => e.tier === tier && e.rango === rango;
const cierre = (horas, conDatos = true) => ({ conDatos, horas });

// ============================================================
// 1. Transiciones desde Tier 1
// ============================================================
ok("T1 con 100.99h sigue en T1",
  igual(proximoEstado({ tier: 1, rango: "base" }, cierre(100.99)), 1, "base"));
ok("T1 con 101h sube a Tier 2 base (umbral inclusivo)",
  igual(proximoEstado({ tier: 1, rango: "base" }, cierre(101)), 2, "base"));
ok("T1 con 115h+ sube PRIMERO a Tier 2 base, nunca a Pro (regla del usuario)",
  igual(proximoEstado({ tier: 1, rango: "base" }, cierre(130)), 2, "base"));
ok("T1 sin datos conserva T1",
  igual(proximoEstado({ tier: 1, rango: "base" }, cierre(150, false)), 1, "base"));

// ============================================================
// 2. Transiciones desde Tier 2 base
// ============================================================
ok("T2 con 100.99h pierde el tier → T1",
  igual(proximoEstado({ tier: 2, rango: "base" }, cierre(100.99)), 1, "base"));
ok("T2 con 101h se mantiene",
  igual(proximoEstado({ tier: 2, rango: "base" }, cierre(101)), 2, "base"));
ok("T2 con 114.99h se mantiene (debajo del umbral Pro)",
  igual(proximoEstado({ tier: 2, rango: "base" }, cierre(114.99)), 2, "base"));
ok("T2 con 115h asciende a Pro (umbral inclusivo)",
  igual(proximoEstado({ tier: 2, rango: "base" }, cierre(115)), 2, "pro"));
ok("T2 con 115.01h asciende a Pro",
  igual(proximoEstado({ tier: 2, rango: "base" }, cierre(115.01)), 2, "pro"));
ok("T2 sin datos conserva T2 base",
  igual(proximoEstado({ tier: 2, rango: "base" }, cierre(50, false)), 2, "base"));

// ============================================================
// 3. Sticky de Pro y Elite
// ============================================================
ok("Pro con 101h se mantiene Pro (sticky)",
  igual(proximoEstado({ tier: 2, rango: "pro" }, cierre(101)), 2, "pro"));
ok("Pro con 114.99h se mantiene Pro",
  igual(proximoEstado({ tier: 2, rango: "pro" }, cierre(114.99)), 2, "pro"));
ok("Pro con 100.99h cae a T1",
  igual(proximoEstado({ tier: 2, rango: "pro" }, cierre(100.99)), 1, "base"));
ok("Pro con 115h asciende a Elite",
  igual(proximoEstado({ tier: 2, rango: "pro" }, cierre(115)), 2, "elite"));
ok("Pro sin datos conserva Pro",
  igual(proximoEstado({ tier: 2, rango: "pro" }, cierre(116, false)), 2, "pro"));
ok("Elite con 101h se mantiene Elite (no necesita 115)",
  igual(proximoEstado({ tier: 2, rango: "elite" }, cierre(101)), 2, "elite"));
ok("Elite con 200h sigue Elite",
  igual(proximoEstado({ tier: 2, rango: "elite" }, cierre(200)), 2, "elite"));
ok("Elite con 100.99h cae a T1",
  igual(proximoEstado({ tier: 2, rango: "elite" }, cierre(100.99)), 1, "base"));
ok("Elite sin datos conserva Elite",
  igual(proximoEstado({ tier: 2, rango: "elite" }, cierre(90, false)), 2, "elite"));

// ============================================================
// 4. Tier 0 fuera del sistema
// ============================================================
ok("Tier 0 con 500h sigue Tier 0",
  igual(proximoEstado({ tier: 0, rango: "base" }, cierre(500)), 0, "base"));
ok("Tier 0 sin datos sigue Tier 0",
  igual(proximoEstado({ tier: 0, rango: "base" }, cierre(0, false)), 0, "base"));

// ============================================================
// 5. cierreMes: fuentes y conDatos
// ============================================================
const c1 = cierreMes({
  hayFilaMes: true, horasAprobadasMes: 80, ttaiFilas: 0, ttaiHoras: 0,
  hayAjuste: false, ajusteHoras: 0,
});
ok("cierre: solo T1 → 80h, con datos", c1.conDatos && c1.horas === 80, `${c1.horas}`);
const c2 = cierreMes({
  hayFilaMes: true, horasAprobadasMes: 50, ttaiFilas: 3, ttaiHoras: 60,
  hayAjuste: false, ajusteHoras: 0,
});
ok("cierre: T1 + TTAI → 110h", c2.conDatos && c2.horas === 110, `${c2.horas}`);
const c3 = cierreMes({
  hayFilaMes: false, horasAprobadasMes: null, ttaiFilas: 0, ttaiHoras: 0,
  hayAjuste: true, ajusteHoras: 5,
});
ok("cierre: solo ajuste en horas → 5h y con datos", c3.conDatos && c3.horas === 5, `${c3.horas}`);
const c4 = cierreMes({
  hayFilaMes: false, horasAprobadasMes: null, ttaiFilas: 2, ttaiHoras: 0,
  hayAjuste: false, ajusteHoras: 0,
});
ok("cierre: filas TTAI en 0h cuentan como datos (degrada si hace falta)",
  c4.conDatos && c4.horas === 0, `conDatos=${c4.conDatos} horas=${c4.horas}`);
const c5 = cierreMes({
  hayFilaMes: false, horasAprobadasMes: null, ttaiFilas: 0, ttaiHoras: 0,
  hayAjuste: false, ajusteHoras: 0,
});
ok("cierre: sin ningún registro → sin datos", !c5.conDatos && c5.horas === 0);

// ============================================================
// 6. Meses: mesAnterior y ventana
// ============================================================
ok("mesAnterior 2026-03 → 2026-02", mesAnterior("2026-03") === "2026-03".replace("03", "02"));
ok("mesAnterior 2026-01 → 2025-12 (salto de año)", mesAnterior("2026-01") === "2025-12");
const vent = ventanaMeses("2026-12");
ok("ventana de 2026-12 = [2026-09, 2026-10, 2026-11] ascendente",
  JSON.stringify(vent) === JSON.stringify(["2026-09", "2026-10", "2026-11"]),
  JSON.stringify(vent));
ok(`VENTANA_MESES = ${VENTANA_MESES}`, VENTANA_MESES === 3);
ok("ventana de 2026-01 cruza el año",
  JSON.stringify(ventanaMeses("2026-01")) === JSON.stringify(["2025-10", "2025-11", "2025-12"]),
  JSON.stringify(ventanaMeses("2026-01")));

// ============================================================
// 7. resolverEstadoMes: prioridades
// ============================================================
const ventana = ventanaMeses("2026-12"); // [09, 10, 11]

// 7a) Fila de la BD del mes activo gana siempre.
const estado = resolverEstadoMes({
  mesActivo: "2026-12",
  rosterTier: 1,
  filasDb: new Map([
    ["2026-12", { tier: 2, rango: "pro" }],
    ["2026-11", { tier: 1, rango: "base" }],
  ]),
  cierres: [cierre(120), cierre(120), cierre(120)],
  ventana,
});
ok("BD del mes activo prevalece (fila 2026-12 = Pro)",
  igual(estado, 2, "pro"), labelEstado(estado));

// 7b) Sin fila del mes activo: se camina desde la última fila de la ventana.
const estado2 = resolverEstadoMes({
  mesActivo: "2026-12",
  rosterTier: 1,
  filasDb: new Map([["2026-11", { tier: 2, rango: "base" }]]),
  cierres: [cierre(120), cierre(120), cierre(116)], // cierre de nov = 116 → Pro
  ventana,
});
ok("Sin fila activa: camina desde la fila 2026-11 con el cierre de nov (116h → Pro)",
  igual(estado2, 2, "pro"), labelEstado(estado2));

// 7c) Sin ninguna fila: semilla del roster y ventana completa.
const estado3 = resolverEstadoMes({
  mesActivo: "2026-12",
  rosterTier: 2,
  filasDb: new Map(),
  cierres: [cierre(120), cierre(40), cierre(40)], // sep 120 → sigue; oct 40 → T1; nov 40 → T1
  ventana,
});
ok("Sin filas: siembra con el roster (T2) y camina la ventana (degrada con 40h)",
  igual(estado3, 1, "base"), labelEstado(estado3));

const estado4 = resolverEstadoMes({
  mesActivo: "2026-12",
  rosterTier: 2,
  filasDb: new Map(),
  cierres: [cierre(30, false), cierre(30, false), cierre(30, false)],
  ventana,
});
ok("Sin filas y meses sin datos: conserva el roster (nunca degrada a ciegas)",
  igual(estado4, 2, "base"), labelEstado(estado4));

// 7d) Semilla T1 que cierra ≥115h: PRIMERO sube a T2 base (nunca directo a
//     Pro), y solo en el mes siguiente (ya estando en T2) puede escalar.
const estado5 = resolverEstadoMes({
  mesActivo: "2026-12",
  rosterTier: 1,
  filasDb: new Map(),
  cierres: [cierre(130), cierre(30, false), cierre(30, false)],
  ventana,
});
ok("T1 que cierra ≥115h: entra a T2 base en el primer mes (no Pro)",
  igual(estado5, 2, "base"), labelEstado(estado5));

// Con cierres consecutivos la escalera es T1 → T2 → Pro → Elite (cada mes
// aplica la transición desde el estado YA ascendido del mes anterior).
const estado6 = resolverEstadoMes({
  mesActivo: "2026-12",
  rosterTier: 1,
  filasDb: new Map(),
  cierres: [cierre(130), cierre(130), cierre(130)],
  ventana,
});
ok("T1 con tres cierres ≥115h seguidos: T1 → T2 → Pro → Elite (cadena)",
  igual(estado6, 2, "elite"), labelEstado(estado6));

// ============================================================
// 8. Labels
// ============================================================
ok("labelEstado Pro = 'Tier 2 Pro'", labelEstado({ tier: 2, rango: "pro" }) === "Tier 2 Pro");
ok("labelEstado Elite = 'Tier 2 Elite'", labelEstado({ tier: 2, rango: "elite" }) === "Tier 2 Elite");
ok("labelCorto Elite = 'T2 ELITE'", labelCortoEstado({ tier: 2, rango: "elite" }) === "T2 ELITE");
ok("estadoDeRoster(2) = T2 base", igual(estadoDeRoster(2), 2, "base"));

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
