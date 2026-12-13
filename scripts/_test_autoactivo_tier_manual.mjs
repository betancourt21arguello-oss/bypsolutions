// Valida supabase/migrations/20261212000000_autoactivo_tier_manual_ajustes.sql
// en PGlite, encima del mundo que ya deja 20261211000000_podio_tier_mes.sql.
//
// Uso: node scripts/_test_autoactivo_tier_manual.mjs
//
// Cubre:
//   1) AUTO-ACTIVO: INSERT en minute_login_dia con >= 1 minuto confiable
//      (hoy Caracas) pasa equipo_empowerlink.estado 'inactivo' → 'activo';
//      0 minutos / fecha vieja / nombre sin cruce NO activan; el cruce por
//      subconjunto de tokens también activa.
//   2) FORZADOS NUNCA DEGRADAN: Luis Díaz (parTier2) cierra < 101h en
//      oct/nov/dic → su fila de diciembre queda Tier 1 con la migración
//      vieja; la nueva la corrige (UPDATE único) y podio_calcular_tier_mes
//      recalcula 2027-01 sin degradarlo. Carla Gomez (no forzada) sigue en
//      Tier 1: el parche no toca a los demás.
//   3) TIER MANUAL: podio_set_tier_manual fija la fila del mes con
//      manual = true; recalcular el mismo mes NO la pisa; rango 'pro'/'elite'
//      solo con tier 2.
//   4) BONO EN DINERO: guardar_ajuste_manual_podio_dolares crea/actualiza un
//      solo ajuste del mes en ajuste_manual_dolares.
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const RUTA_BASE = "supabase/migrations/20261211000000_podio_tier_mes.sql";
const RUTA_NUEVA = "supabase/migrations/20261212000000_autoactivo_tier_manual_ajustes.sql";
const sqlBase = fs.readFileSync(RUTA_BASE, "utf8").replace(/^﻿/, "");
const sqlNueva = fs.readFileSync(RUTA_NUEVA, "utf8").replace(/^﻿/, "");

const db = await PGlite.create();
let failed = false;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}`);
  if (!ok) failed = true;
};

await db.exec(`
  -- PGlite no empaqueta unaccent: stub con la misma firma que usa Supabase.
  CREATE FUNCTION public.unaccent(t text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$ SELECT t $fn$;
  CREATE FUNCTION public._byp_norm(s text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT trim(regexp_replace(lower(COALESCE(s,'')), '\\\\s+', ' ', 'g')) $fn$;
  DO $do$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  END $do$;

  -- Tablas fuente que leen las migraciones.
  CREATE TABLE public.daily_podio (
    fecha date NOT NULL,
    nombre text NOT NULL,
    horas_del_dia numeric(6,2) NOT NULL DEFAULT 0,
    horas_aprobadas_dia numeric(6,2)
  );
  CREATE TABLE public.equipo_tier2_daily (
    id bigserial PRIMARY KEY,
    email text NOT NULL,
    nombre text,
    fecha date NOT NULL,
    approved_hours numeric(8,2)
  );
  CREATE TABLE public.ajustes_manuales (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre text NOT NULL,
    ajuste_manual_monto numeric,
    ajuste_manual_dolares numeric NOT NULL DEFAULT 0,
    ajuste_manual_concepto text,
    ajuste_manual_fecha date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.minute_login_dia (
    id bigserial PRIMARY KEY,
    email_minute text NOT NULL,
    agente_nombre text,
    fecha date NOT NULL,
    logged_in boolean NOT NULL DEFAULT false,
    minutos numeric(10,2) NOT NULL DEFAULT 0,
    confiable boolean NOT NULL DEFAULT false
  );
  CREATE TABLE public.equipo_empowerlink (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre text NOT NULL,
    email text,
    estado text,
    nivel text,
    origen text DEFAULT 'equipo',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  -- La RPC VIEJA (solo p_nombre): la migración base debe poder dropearla.
  CREATE FUNCTION public.get_podio_ajustes_manuales(p_nombre text DEFAULT NULL)
  RETURNS TABLE (
    id uuid, nombre text, ajuste_manual_monto numeric,
    ajuste_manual_dolares numeric, ajuste_manual_concepto text,
    ajuste_manual_fecha date, created_at timestamptz, updated_at timestamptz
  )
  LANGUAGE sql AS $$
    SELECT a.id, a.nombre, a.ajuste_manual_monto, a.ajuste_manual_dolares,
           a.ajuste_manual_concepto, a.ajuste_manual_fecha, a.created_at, a.updated_at
    FROM public.ajustes_manuales a
    WHERE p_nombre IS NULL OR a.nombre = p_nombre
    ORDER BY a.ajuste_manual_fecha DESC, a.created_at DESC;
  $$;

  -- Fixture de equipo (roster del podio).
  CREATE TABLE public._fixture_equipo (
    nombre text NOT NULL,
    tier int NOT NULL,
    email text,
    emails text[]
  );
  INSERT INTO public._fixture_equipo (nombre, tier, email, emails) VALUES
    ('Luis Diaz',      2, 'luis@t2.com',  NULL),
    ('Carla Gomez',    1, 'carla@x.com',  NULL),
    ('Maite Chacon',   1, 'maite@x.com',  NULL);
  CREATE FUNCTION public.get_podio_equipo()
  RETURNS TABLE (nombre text, tier int, email text, emails text[])
  LANGUAGE sql STABLE AS $$
    SELECT f.nombre, f.tier, f.email, f.emails FROM public._fixture_equipo f;
  $$;

  -- Equipo EmpowerLink: todos inactivos para probar la activación automática.
  INSERT INTO public.equipo_empowerlink (nombre, estado) VALUES
    ('Luis Diaz',    'inactivo'),
    ('Carla Gomez',  'inactivo'),
    ('Maite Chacon', 'inactivo'),
    ('Rocco Vega',   'activo');

  -- Cierres < 101h en oct/nov/dic: con la regla vieja Luis degrada a T1.
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia, horas_aprobadas_dia) VALUES
    ('2026-10-07', 'Luis Diaz',   50, 50),
    ('2026-11-07', 'Luis Diaz',   50, 50),
    ('2026-12-07', 'Luis Diaz',   50, 50),
    ('2026-11-07', 'Carla Gomez', 50, 50),
    ('2026-12-07', 'Carla Gomez', 50, 50);
`);

// ---------------------------------------------------------------------------
// Mundo base: 20261211000000 (con su backfill sep..dic 2026)
// ---------------------------------------------------------------------------
try {
  await db.exec(sqlBase);
  check(true, "migración base aplicada (backfill 2026-09..2026-12)");
} catch (e) {
  check(false, `migración base aplicada: ${e.message}`);
}

// Ojo: 'manual' solo existe DESPUÉS de aplicar la migración nueva; por eso
// esta consulta base no la incluye.
const tierDe = async (mes, nombre) => {
  const r = await db.query(
    `SELECT tier, rango FROM public.podio_tier_mes WHERE mes = $1 AND nombre = $2`,
    [mes, nombre]
  );
  return r.rows[0] ?? null;
};
const tierManualDe = async (mes, nombre) => {
  const r = await db.query(
    `SELECT tier, rango, manual FROM public.podio_tier_mes WHERE mes = $1 AND nombre = $2`,
    [mes, nombre]
  );
  return r.rows[0] ?? null;
};

// Con la regla vieja (antes de la migración nueva) Luis cierra <101h → T1.
const luisDicViejo = await tierDe("2026-12", "Luis Diaz");
check(luisDicViejo && Number(luisDicViejo.tier) === 1,
  `precondición: con la regla vieja Luis cierra dic en Tier 1 (tier=${luisDicViejo?.tier})`);

// Aplicación 1ª: instala el trigger, corrige las filas forzadas y crea las RPCs.
try {
  await db.exec(sqlNueva);
  check(true, "migración nueva aplicada (1ª vez)");
} catch (e) {
  check(false, `migración nueva aplicada (1ª vez): ${e.message}`);
}

// ---------------------------------------------------------------------------
// 1) AUTO-ACTIVO POR MINUTE
// ---------------------------------------------------------------------------
const hoyCaracas = `(now() AT TIME ZONE 'America/Caracas')::date`;

// a) >= 1 minuto confiable hoy → activa.
await db.query(
  `INSERT INTO public.minute_login_dia (email_minute, agente_nombre, fecha, minutos, confiable)
   VALUES ('luis@minute.io', 'Luis Diaz', ${hoyCaracas}, 5, true)`);
let luis = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Luis Diaz'`);
check(luis.rows[0].estado === "activo",
  "auto-activo: 5 min hoy (nombre exacto) pasa inactivo → activo");

// b) 0 minutos → NO activa.
await db.query(
  `INSERT INTO public.minute_login_dia (email_minute, agente_nombre, fecha, minutos, confiable)
   VALUES ('carla@minute.io', 'Carla Gomez', ${hoyCaracas}, 0, true)`);
let carla = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Carla Gomez'`);
check(carla.rows[0].estado === "inactivo", "auto-activo: 0 minutos NO activa");

// c) confiable = false → NO activa.
await db.query(
  `INSERT INTO public.minute_login_dia (email_minute, agente_nombre, fecha, minutos, confiable)
   VALUES ('x@minute.io', 'Carla Gomez', ${hoyCaracas}, 9, false)`);
carla = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Carla Gomez'`);
check(carla.rows[0].estado === "inactivo", "auto-activo: lectura no confiable NO activa");

// d) fecha vieja (> ayer Caracas) → NO activa.
await db.query(
  `INSERT INTO public.minute_login_dia (email_minute, agente_nombre, fecha, minutos, confiable)
   VALUES ('x@minute.io', 'Carla Gomez', (${hoyCaracas} - 3), 9, true)`);
carla = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Carla Gomez'`);
check(carla.rows[0].estado === "inactivo", "auto-activo: fecha de días anteriores NO activa");

// e) cruce por subconjunto de tokens: forma larga en Minute, corta en equipo.
await db.query(
  `INSERT INTO public.minute_login_dia (email_minute, agente_nombre, fecha, minutos, confiable)
   VALUES ('maite@minute.io', 'Maite Lorena Chacon Macias', ${hoyCaracas}, 12, true)`);
const maite = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Maite Chacon'`);
check(maite.rows[0].estado === "activo",
  "auto-activo: cruce por tokens (Maite Lorena Chacon Macias ↔ Maite Chacon)");

// f) UPDATE de la misma fila también dispara (upsert del sync).
await db.query(
  `UPDATE public.minute_login_dia SET minutos = 3
   WHERE agente_nombre = 'Carla Gomez' AND confiable = true AND minutos = 0`);
carla = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Carla Gomez'`);
check(carla.rows[0].estado === "activo", "auto-activo: UPDATE de minutos a ≥1 también activa");

// g) un agente ya activo no se rompe.
const rocco = await db.query(`SELECT estado FROM public.equipo_empowerlink WHERE nombre = 'Rocco Vega'`);
check(rocco.rows[0].estado === "activo", "auto-activo: el estado 'activo' existente se conserva");

// ---------------------------------------------------------------------------
// 2) FORZADOS NUNCA DEGRADAN (UPDATE único + parche del cálculo)
// ---------------------------------------------------------------------------
const luisDic = await tierDe("2026-12", "Luis Diaz");
check(luisDic && Number(luisDic.tier) === 2 && luisDic.rango === "base",
  `migración nueva: la fila de diciembre de Luis (forzado) pasa a Tier 2 (tier=${luisDic?.tier})`);
const luisNov = await tierDe("2026-11", "Luis Diaz");
check(luisNov && Number(luisNov.tier) === 2, "migración nueva: noviembre de Luis también corregido");
const carlaDic = await tierDe("2026-12", "Carla Gomez");
check(carlaDic && Number(carlaDic.tier) === 1,
  "migración nueva: Carla (no forzada) sigue en Tier 1 (el parche no la toca)");

// Recalcular diciembre no pisa la corrección (y el WHERE manual ya existe).
try {
  await db.exec(sqlNueva);
  check(true, "migración nueva aplicada (2ª vez, idempotente)");
} catch (e) {
  check(false, `migración nueva aplicada (2ª vez): ${e.message}`);
}
const luisDic2 = await tierDe("2026-12", "Luis Diaz");
check(luisDic2 && Number(luisDic2.tier) === 2, "idempotente: Luis sigue en Tier 2 tras re-aplicar");

// Cálculo del mes siguiente: cierre de diciembre = 50h → transición diría T1,
// el parche lo mantiene en T2. Carla (control) sigue en T1.
await db.query(`SELECT public.podio_calcular_tier_mes('2027-01')`);
const luisEne = await tierDe("2027-01", "Luis Diaz");
check(luisEne && Number(luisEne.tier) === 2,
  `cálculo 2027-01: Luis cierra dic con 50h y NO degrada (tier=${luisEne?.tier})`);
const carlaEne = await tierDe("2027-01", "Carla Gomez");
check(carlaEne && Number(carlaEne.tier) === 1,
  "cálculo 2027-01: Carla (no forzada) degrada/conserva Tier 1 normalmente");

// ---------------------------------------------------------------------------
// 3) TIER MANUAL DESDE /admin
// ---------------------------------------------------------------------------
const mesActual = (await db.query(
  `SELECT to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM') m`
)).rows[0].m;
await db.query(`SELECT public.podio_set_tier_manual('Luis Diaz', 0, 'base')`);
const luisT0 = await tierManualDe(mesActual, "Luis Diaz");
check(luisT0 && Number(luisT0.tier) === 0 && luisT0.manual === true,
  "podio_set_tier_manual: fija Tier 0 con manual = true");

// Recalcular el mes NO pisa la fila manual (WHERE manual = false).
await db.query(`SELECT public.podio_calcular_tier_mes($1)`, [mesActual]);
const luisTrasRecalc = await tierManualDe(mesActual, "Luis Diaz");
check(luisTrasRecalc && Number(luisTrasRecalc.tier) === 0 && luisTrasRecalc.manual === true,
  "recalcular el mes respeta la fila manual del admin");

// rango pro/elite solo con tier 2; con tier 1 vuelve a base.
await db.query(`SELECT public.podio_set_tier_manual('Carla Gomez', 2, 'elite')`);
const carlaPro = await tierManualDe(mesActual, "Carla Gomez");
check(carlaPro && Number(carlaPro.tier) === 2 && carlaPro.rango === "elite",
  "podio_set_tier_manual: Tier 2 Élite aceptado");
await db.query(`SELECT public.podio_set_tier_manual('Carla Gomez', 1, 'elite')`);
const carlaT1 = await tierManualDe(mesActual, "Carla Gomez");
check(carlaT1 && Number(carlaT1.tier) === 1 && carlaT1.rango === "base",
  "podio_set_tier_manual: Tier 1 fuerza rango base");

// ---------------------------------------------------------------------------
// 4) BONO EN DINERO (ajuste manual en dólares)
// ---------------------------------------------------------------------------
await db.query(
  `SELECT public.guardar_ajuste_manual_podio_dolares('Luis Diaz', 25, 'Bono diciembre', '2026-12-15')`);
let aj = await db.query(
  `SELECT * FROM public.get_podio_ajustes_manuales(NULL, '2026-12') WHERE nombre = 'Luis Diaz'`);
check(aj.rows.length === 1 && Number(aj.rows[0].ajuste_manual_dolares) === 25
  && aj.rows[0].ajuste_manual_concepto === "Bono diciembre",
  "bono en dinero: crea el ajuste del mes (25 USD)");

await db.query(
  `SELECT public.guardar_ajuste_manual_podio_dolares('Luis Diaz', 40, 'Bono corregido', '2026-12-20')`);
aj = await db.query(
  `SELECT * FROM public.get_podio_ajustes_manuales(NULL, '2026-12') WHERE nombre = 'Luis Diaz'`);
check(aj.rows.length === 1 && Number(aj.rows[0].ajuste_manual_dolares) === 40,
  "bono en dinero: segunda llamada actualiza (sigue siendo 1 fila del mes)");
check(aj.rows[0].ajuste_manual_monto == null,
  "bono en dinero: no toca ajuste_manual_monto (horas)");

// monto negativo rechazado.
let rechazado = false;
try {
  await db.query(`SELECT public.guardar_ajuste_manual_podio_dolares('Luis Diaz', -5, 'x', NULL)`);
} catch {
  rechazado = true;
}
check(rechazado, "bono en dinero: monto negativo rechazado");

console.log(failed ? "\nFALLÓ al menos una aserción" : "\nTodas las aserciones OK");
process.exit(failed ? 1 : 0);
