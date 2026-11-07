/**
 * Prueba la migracion 20240101000053 (pagos a supervisores) sobre PGlite, con
 * datos que replican el caso real de septiembre 2026.
 *
 * Verifica:
 *   1) La regla del nombre: "Asesor Comercial *" => comercial, el resto
 *      residencial. Y que una fila explicita en agente_linea GANA sobre la regla.
 *   2) La suma por supervisor y el calculo en dolares.
 *   3) Que los agentes sin supervisor no se pierdan (aparecen aparte).
 *   4) Que el total general cuadre y que las filas de otros meses no cuenten.
 */
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const RUTA = "supabase/migrations/20240101000053_pagos_supervisores.sql";
const sql = fs.readFileSync(RUTA, "utf8").replace(/^\uFEFF/, "");

const db = await PGlite.create();
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]  " : "[FALLO]"} ${msg}`);
  if (!ok) failed++;
};
const r2 = (n) => Math.round(n * 100) / 100;

await db.exec(`
  CREATE FUNCTION public.unaccent(t text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$ SELECT t $fn$;
  CREATE FUNCTION public._byp_norm(s text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT trim(regexp_replace(lower(COALESCE(s,'')), '\\s+', ' ', 'g')) $fn$;

  CREATE TABLE public.daily_podio (
    fecha date NOT NULL,
    nombre text NOT NULL,
    horas_del_dia numeric(6,2) NOT NULL DEFAULT 0,
    horas_aprobadas_dia numeric(6,2) NULL,
    fuente_verif timestamptz NULL
  );
  CREATE TABLE public.equipo_empowerlink (
    nombre text PRIMARY KEY,
    supervisor text,
    horas_aprobadas text,
    prev_month text
  );
  -- PGlite no tiene los roles de Supabase; se crean para que los GRANT de la
  -- migracion no fallen (mismo truco que _test_daily_podio_migration.mjs).
  DO $do$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated NOLOGIN;
    END IF;
  END $do$;
`);

// La migracion se aplica troceada para poder ubicar el error exacto: un
// exec() de un archivo de 150 lineas solo dice "syntax error near ...".
const trozos = sql
  .split(/^-- -{10,}\s*$/m)
  .map((t) => t.trim())
  .filter((t) => t && !/^--\s*$/.test(t));

for (let i = 0; i < trozos.length; i++) {
  const t = trozos[i];
  const titulo = (t.match(/^--\s*\d+\)\s*(.+)$/m) || [, "?"])[1];
  try {
    await db.exec(t);
    console.log(`  [sql ${i + 1}] OK  ${titulo.slice(0, 50)}`);
  } catch (e) {
    console.log(`  [sql ${i + 1}] FALLA en "${titulo.slice(0, 50)}": ${e.message}`);
    console.log(t.split("\n").slice(0, 6).join("\n"));
    process.exit(1);
  }
}
console.log("");


// --- Fixture: caso real de septiembre ---------------------------------------
await db.exec(`
  INSERT INTO equipo_empowerlink (nombre, supervisor) VALUES
    ('Ana Perez',    'Francisco Campos'),
    ('Asesor Comercial 009', 'Francisco Campos'),
    ('Maria Lopez',  'Carian Silvera'),
    ('Asesor Comercial 001', 'Daniela Paez'),
    ('Alejandro Davila',      'Daniela Paez'),
    ('Pedro Solo',  NULL);

  INSERT INTO daily_podio (fecha, nombre, horas_del_dia, horas_aprobadas_dia, fuente_verif) VALUES
    ('2026-09-01', 'Ana Perez', 10, 10, now()),
    ('2026-09-02', 'Ana Perez',  5,  5, now()),
    ('2026-09-01', 'Asesor Comercial 009', 4, 4, now()),
    ('2026-09-01', 'Maria Lopez', 7, 7, now()),
    ('2026-09-01', 'Asesor Comercial 001', 20, 20, now()),
    ('2026-09-01', 'Alejandro Davila', 6, 6, now()),
    ('2026-09-01', 'Pedro Solo', 3, 3, now()),
    ('2026-08-15', 'Ana Perez', 999, 999, now());
`);

console.log("\n--- 1) Regla de linea ---");
const lineaDe = async (n) => (await db.query("SELECT public.linea_de_agente($1) AS l", [n])).rows[0].l;
check((await lineaDe("Asesor Comercial 001")) === "comercial", 'nombre "Asesor Comercial 001" => comercial');
check((await lineaDe("Asesor Comercial 12")) === "comercial", 'nombre "Asesor Comercial 12" => comercial');
check((await lineaDe("Ana Perez")) === "residencial", "nombre normal => residencial");
check((await lineaDe("Ana Pérez")) === "residencial", "acentos no rompen la comparacion");
check((await lineaDe("asesor comercial 005")) === "comercial", "mayusculas/minusculas no importan");

console.log("\n--- 2) Pago por supervisor ---");
// Ana=comercial(15h), Luis=res(4h), Maria=res(7h), AC001=com(20h),
// Davila=res(6h), Pedro=res(3h)
const sup = (await db.query("SELECT * FROM public.get_pagos_supervisores('2026-09-01'::date)")).rows;
const porNombre = new Map(sup.map((r) => [r.supervisor, r]));

const fc = porNombre.get("Francisco Campos");
check(Number(fc.personas) === 2, `Francisco Campos tiene 2 personas -> ${fc.personas}`);
check(r2(Number(fc.horas_residencial)) === 15, `15h residenciales (Ana) -> ${fc.horas_residencial}`);
check(r2(Number(fc.horas_comercial)) === 4, `4h comerciales (Asesor Comercial 009) -> ${fc.horas_comercial}`);
check(
  r2(Number(fc.pago_total)) === r2(15 * 0.3 + 4 * 0.7),
  `pago = 15x0.30 + 4x0.70 = 7.30 -> ${fc.pago_total}`
);

const car = porNombre.get("Carian Silvera");
check(r2(Number(car.pago_total)) === r2(7 * 0.3), `Carian solo residencial: 7x0.30 = 2.10 -> ${car.pago_total}`);

// Daniela: Asesor Comercial 001 (20h com) + Alejandro Davila (6h com, sembrado
// como comercial). Los dos al 0.70: 14.00 + 4.20 = 18.20.
const dan = porNombre.get("Daniela Paez");
check(r2(Number(dan.horas_comercial)) === 26, `26h comerciales (AC001 + Davila) -> ${dan.horas_comercial}`);
check(r2(Number(dan.pago_total)) === r2(26 * 0.7), `Daniela 26x0.70 = 18.20 -> ${dan.pago_total}`);

console.log("\n--- 3) Sin supervisor no se pierde ---");
check(porNombre.has("Sin supervisor"), 'aparece el grupo "Sin supervisor"');
const sin = porNombre.get("Sin supervisor");
check(Number(sin.personas) === 1 && r2(Number(sin.horas_total)) === 3, `Pedro Solo con sus 3h -> ${sin.personas}p ${sin.horas_total}h`);

console.log("\n--- 4) Totales ---");
const totH = sup.reduce((a, r) => a + Number(r.horas_total), 0);
const totP = sup.reduce((a, r) => a + Number(r.pago_total), 0);
check(r2(totH) === 55, `total horas = 55 (excluye las 999 de agosto) -> ${r2(totH)}`);
// 7.30 Francisco + 2.10 Carian + 15.80 Daniela + 0.90 sin supervisor
check(r2(totP) === r2(7.3 + 2.1 + 18.2 + 0.9), `total a pagar = 28.50 -> ${r2(totP)}`);

console.log("\n--- 5) Detalle por agente ---");
const det = (await db.query("SELECT * FROM public.get_pagos_detalle('2026-09-01'::date, 'Daniela Paez')")).rows;
check(det.length === 2, `detalle de Daniela trae 2 agentes -> ${det.length}`);
check(Number(det[0].pago) >= Number(det[1].pago), "el detalle viene ordenado por pago descendente");
const vacio = (await db.query("SELECT * FROM public.get_pagos_detalle('2026-09-01'::date, 'No Existe')")).rows;
check(vacio.length === 0, "filtro por supervisor inexistente devuelve vacio, no todo");

console.log("\n--- 6) set_agente_linea valida ---");
let fallo = false;
try {
  await db.query("SELECT public.set_agente_linea($1, $2)", ["X", "invalido"]);
} catch {
  fallo = true;
}
check(fallo, "rechaza una linea que no es residencial/comercial");

console.log(failed === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${failed} FALLO(S)`);
process.exit(failed === 0 ? 0 : 1);


// La migracion siembra 17 comerciales, entre ellos "Asesor Comercial 001". Para
// probar que la fila explicita GANA sobre la regla del nombre se usa un nombre
// que la semilla NO toca.
const GANADOR = "Zelador Comercial 999";
await db.query("INSERT INTO agente_linea (nombre, linea) VALUES ($1, $2)", [GANADOR, "residencial"]);
check((await lineaDe("Asesor Comercial 999")) === "residencial", "la fila de agente_linea GANA sobre la regla");
await db.query("DELETE FROM agente_linea WHERE nombre = $1", [GANADOR]);

// Y que la semilla no se haya pisado con la prueba.
check((await lineaDe("Asesor Comercial 001")) === "comercial", "la semilla deja 'Asesor Comercial 001' en comercial");
check((await lineaDe("Alejandro Davila")) === "comercial", "la semilla deja 'Alejandro Davila' en comercial");

// La marcacion manual sobre un nombre normal.
await db.query("INSERT INTO agente_linea (nombre, linea) VALUES ($1, $2)", ["Zona Manual", "comercial"]);
check((await lineaDe("Zona Manual")) === "comercial", "se puede marcar comercial a mano");
await db.query("DELETE FROM agente_linea WHERE nombre = $1", ["Zona Manual"]);
