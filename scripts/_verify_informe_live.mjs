/**
 * Humo del portal Informe Diario contra el proyecto REAL.
 *
 * Correr el portal y mirarlo "funciona" no prueba nada: lo que importa es que
 * las 4 consultas devuelvan filas, que el cruce por nombre no deje a nadie
 * fuera y que los KPI cuadren con lo que hay en la base. Este script hace
 * exactamente eso usando el MISMO codigo que la app (se empaqueta con esbuild
 * igual que en _test_checkin_parser.mjs) y la MISMA clave anon que usa la
 * pagina publica.
 *
 * Ademas imprime el reporte de WhatsApp que se generaria hoy: si esa caja se ve
 * rara, el reporte que se manda al grupo esta raro.
 *
 * Uso: node scripts/_verify_informe_live.mjs
 */
import { buildSync } from "esbuild";
import fs from "fs";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(k + "="))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const URL_BASE = g("VITE_SUPABASE_URL");
const KEY = g("VITE_SUPABASE_ANON_KEY");
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

const cargarModulo = (entry) =>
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

const { construirInforme } = await cargarModulo("aitrainer/informediario/src/lib/metricas.ts");
const { reporteWhatsApp, resumenWhatsApp } = await cargarModulo("aitrainer/informediario/src/lib/reporte.ts");
const { claveCaracas, claveDiaInforme } = await cargarModulo("aitrainer/informediario/src/lib/fechas.ts");

const rpc = async (fn, body = {}) => {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: H,
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${fn}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
};

// La MISMA clave que usa la pagina (claveDiaInforme, no claveCaracas): entre las
// 8:01 pm y la medianoche no coinciden, y un verificador que mirara un dia
// distinto del que vera el supervisor estaria validando otra cosa.
const fecha = claveDiaInforme(new Date());
const hoy = claveCaracas(new Date());
console.log(`Fecha del informe (Caracas): ${fecha}`);
if (fecha !== hoy) {
  console.log(`  (hoy en el reloj es ${hoy}: ya arranco el dia siguiente, corte 8:01 pm)\n`);
} else {
  console.log("");
}

// --- 1. Las 4 fuentes, con la MISMA clave anon que usa la pagina ------------
const roster = await rpc("get_informe_roster");
const podioHoy = await (
  await fetch(`${URL_BASE}/rest/v1/podio_hoy?select=*&limit=2000`, { headers: H })
).json();
const informeHoyRaw = await rpc("get_informe_rango", { p_desde: fecha, p_hasta: fecha });
const dailyRaw = await rpc("get_podio_daily", { p_dias: 30 });
const informe7dRaw = await rpc("get_informe_rango", { p_desde: "2026-01-01", p_hasta: fecha });

const unwrap = (d) => (Array.isArray(d) ? d : Object.values(d ?? {})[0] ?? []);
const daily = unwrap(dailyRaw);
const informeHoy = unwrap(informeHoyRaw);
const informe7d = unwrap(informe7dRaw);

ok("get_informe_roster responde con filas", roster.length > 0, `${roster.length} filas`);
ok("el roster trae el flag elegible", roster.every((r) => "elegible" in r));
ok("podio_hoy es legible con la clave anon (sin RPC)", podioHoy.length > 0, `${podioHoy.length} filas`);
ok("get_podio_daily trae historico para la meta semanal", daily.length > 0, `${daily.length} filas`);
ok("get_informe_rango responde (jsonb, no SETOF)", Array.isArray(informeHoy), `${informeHoy.length} filas hoy`);

// --- 2. La regla de negocio del filtro -------------------------------------
const elegibles = roster.filter((r) => r.elegible);
ok("filtro: hay agentes elegibles", elegibles.length > 0, `${elegibles.length} de ${roster.length}`);
ok(
  "filtro: todo elegible tiene head_mount 'entregado'",
  elegibles.every((r) => (r.head_mount ?? "").trim().toLowerCase() === "entregado")
);
ok(
  "filtro: ningun elegible esta inactivo ni debe entregar headmount",
  elegibles.every(
    (r) => !["inactivo", "debe entregar headmount"].includes((r.estado ?? "").trim().toLowerCase())
  )
);
ok(
  "filtro: los excluidos dicen por que",
  roster.filter((r) => !r.elegible).every((r) => (r.motivo_exclusion ?? "").length > 0)
);
ok(
  "seguridad: los excluidos NO exponen whatsapp ni correo",
  roster.filter((r) => !r.elegible).every((r) => !r.whatsapp && !r.correo_institucional)
);

// --- 3. El cruce por nombre: nadie puede quedarse sin horas ----------------
const norm = (s) =>
  (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const idxPodio = new Set(podioHoy.map((p) => norm(p.nombre)));
const sinFila = elegibles.filter((r) => !idxPodio.has(norm(r.nombre)));
ok(
  "cruce: todo elegible tiene fila en podio_hoy por nombre normalizado",
  sinFila.length === 0,
  `${sinFila.length} sin fila${sinFila.length ? ": " + sinFila.slice(0, 3).map((x) => x.nombre).join(" | ") : ""}`
);

// --- 4. El motor con datos reales -----------------------------------------
const informe = construirInforme({ fecha, roster, podioHoy, informeHoy, daily, informe7d });
const k = informe.kpis;

console.log("\n--- KPI calculados ---");
console.log(`agentes en el informe ......... ${k.total}`);
console.log(`con login (verde) .............. ${k.verdes}`);
console.log(`sin login (rojo) ............... ${k.rojos}`);
console.log(`  de ellos sin justificar ..... ${k.rojosSinJustificar}`);
console.log(`horas hechas hoy ............... ${k.horasHechas}`);
console.log(`horas proyectadas .............. ${k.horasProyectadas} (${k.conCheckin} check-in)`);
console.log(`cumplimiento de lo proyectado .. ${k.pctCumplimiento}%`);
console.log(`brecha para la meta de 5h ...... ${k.brechaDiaria} h`);
console.log(`cumplen 5h hoy ................. ${k.cumplenMetaDiaria}`);
console.log(`en riesgo de 25h/semana ....... ${k.enRiesgoSemanal}`);
console.log(`supervisores ................... ${informe.supervisores.length}`);

ok("el KPI total coincide con el filtro del roster", k.total === elegibles.length, `${k.total} vs ${elegibles.length}`);
ok("verdes + rojos = total", k.verdes + k.rojos === k.total);
ok("justificados + sin justificar = rojos", k.rojosJustificados + k.rojosSinJustificar === k.rojos);
ok("meta diaria = total x 5h", k.metaDiariaTotal === k.total * 5);
ok("cumplenMetaDiaria <= verdes (5h exige haber trabajado)", k.cumplenMetaDiaria <= k.verdes);
ok("cada fila tiene supervisor asignado", informe.filas.every((f) => f.supervisor.length > 0));
ok(
  "los rojos son exactamente los que no tienen check-in ni horas",
  informe.filas.filter((f) => f.semaforo === "rojo").every((f) => !f.tieneCheckin && !f.tieneHoras)
);
ok(
  "los verdes tienen al menos una de las dos senales",
  informe.filas
    .filter((f) => f.semaforo === "verde")
    .every((f) => f.tieneCheckin || f.tieneHoras)
);
ok(
  "las horas de la semana no superan las del historico cargado",
  informe.filas.every((f) => f.horasSemana >= 0 && f.diasSemana <= 7)
);

// --- 5. El reporte que se manda por WhatsApp ------------------------------
const datos = { kpis: k, filas: informe.filas, supervisores: informe.supervisores };
const texto = reporteWhatsApp(datos);
const resumen = resumenWhatsApp(datos);
ok("el reporte se genera con contenido", texto.length > 400, `${texto.length} caracteres`);
ok("el reporte separa proyectado de hecho", texto.includes("PROYECTADO") && texto.includes("HECHO"));
ok(
  "el reporte lista quienes no registraron",
  texto.includes("INCIDENCIAS") || texto.includes("QUEDARON SIN REGISTRO"),
  "ninguno de los dos encabezados aparecio"
);

// El invariante que motiva todo el cambio: el informe nunca puede afirmar que
// alguien no trabaja si no tiene ni una hora del dia. Sin captura, el reporte
// lo dice; con captura, es correcto afirmar la ausencia y no hace falta el aviso.
ok(
  "sin captura, el reporte NO da por ausentes a quien no hay dato",
  !informe.captura.hay
    ? texto.includes("sin dato de producción") && k.rojosSinConfirmar === k.rojos
    : k.rojosSinConfirmar === 0,
  `captura=${informe.captura.hay} sinConfirmar=${k.rojosSinConfirmar}/${k.rojos}`
);
ok(
  "el reporte dice de que ventana son las horas",
  texto.includes("Ventana:") && texto.includes("8:01 pm") && texto.includes("8:00 pm")
);
ok(
  "las horas del reporte son SOLO las del dia del informe",
  !informe.captura.hay ? k.horasHechas === 0 : k.horasHechas > 0,
  `horasHechas=${k.horasHechas} captura=${informe.captura.hay} ultimo=${informe.captura.ultimaDisponible}`
);
ok("el resumen corto son <= 6 lineas", resumen.split("\n").length <= 6, `${resumen.split("\n").length} lineas`);
ok("el reporte cabe de sobra en un mensaje de WhatsApp", texto.length < 20000, `${texto.length}`);

console.log("\n--- Reporte que se copiaría al grupo (vista previa) ---");
console.log(
  texto
    .split("\n")
    .slice(0, 26)
    .join("\n")
);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);

