// Valida supabase/migrations/20261211000000_podio_tier_mes.sql en PGlite.
//
// Uso: node scripts/_test_podio_tier_mes.mjs
//
// Levanta el mundo mínimo que la migración da por hecho (unaccent stub,
// _byp_norm, roles anon/authenticated, daily_podio, equipo_tier2_daily,
// ajustes_manuales, la RPC vieja de ajustes y un get_podio_equipo de
// fixture) y aplica el archivo ENTERO dos veces: la segunda no puede fallar.
//
// La migración trae su backfill ([M-3..M-1] + mes corriente), así que con
// fecha real de diciembre 2026 calcula 2026-09..2026-12 en el acto. El
// fixture cubre la cadena completa:
//   · Ana (T1 cierra 101h en oct → T2 en nov; nov sin datos → se conserva)
//   · Fern (T1 cierra 100h exactas → sigue T1)
//   · Beto (T2 cierra 115h en nov → PRO en dic)
//   · Carla (T2 cierra 50h → vuelve a T1)
//   · Dana (Pro con 110h → se mantiene Pro) y Eli (Pro con 116h → ELITE)
//   · Maite: persona forzada con cuenta T2 de otro nombre (subset de tokens)
//   · Tayron: horas TTAI que entran por el email SEMILLA de getEmailsAdicionales
//   · Fihama: fila T1 forzada + fila T2 pareada (parTier2)
//   · Rocco (T2 sin ningún dato → identidad) · Gina (ajuste en horas)
//   · Hugo (ajuste solo en DÓLARES: cuenta como dato, 0 horas → T2 cae a T1)
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const RUTA = "supabase/migrations/20261211000000_podio_tier_mes.sql";
const sql = fs.readFileSync(RUTA, "utf8").replace(/^﻿/, "");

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
  -- preexisting de la migracion 20240101000032
  CREATE FUNCTION public._byp_norm(s text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT trim(regexp_replace(lower(COALESCE(s,'')), '\\\\s+', ' ', 'g')) $fn$;
  -- PGlite no tiene los roles de Supabase (mismo truco que
  -- _test_daily_podio_migration.mjs): los GRANT de la migracion los exigen.
  DO $do$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated;
    END IF;
  END $do$;

  -- Tablas fuente con la forma minima que leen las funciones de la migracion.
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

  -- La RPC VIEJA (solo p_nombre): la migracion debe poder dropearla.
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

  -- Fixture de equipo: replica el shape de get_podio_equipo() que lee
  -- podio_calcular_tier_mes (nombre/tier/email/emails).
  CREATE TABLE public._fixture_equipo (
    nombre text NOT NULL,
    tier int NOT NULL,
    email text,
    emails text[]
  );
  INSERT INTO public._fixture_equipo (nombre, tier, email, emails) VALUES
    ('Ana Lopez',            1, 'ana@x.com',    NULL),
    ('Fern Soto',            1, 'fern@x.com',   NULL),
    ('Gina Solis',           1, 'gina@x.com',   NULL),
    ('Hugo Vera',            2, 'hugo@t2.com',  NULL),
    ('Beto Ruiz',            2, 'beto@t2.com',  NULL),
    ('Carla Diaz',           2, 'carla@t2.com', NULL),
    ('Dana Perez',           2, 'dana@t2.com',  NULL),
    ('Eli Mora',             2, 'eli@t2.com',   NULL),
    ('Rocco Vega',           2, 'rocco@t2.com', NULL),
    ('Maite Lorena Chacon Macias', 1, 'maite@x.com', NULL),
    ('Maite chacon',         2, 'maite.t2@t2.com', NULL),
    ('Tayron Alvarez Mata',  1, 'tayron@x.com', NULL),
    ('Fihama Rosa Villarroel', 1, 'fihama@x.com', NULL),
    ('Fihama Villarroel',    2, 'fihama2@t2.com', NULL);

  CREATE FUNCTION public.get_podio_equipo()
  RETURNS TABLE (nombre text, tier int, email text, emails text[])
  LANGUAGE sql STABLE AS $$
    SELECT f.nombre, f.tier, f.email, f.emails FROM public._fixture_equipo f;
  $$;

  -- ---------------------------------------------------------------
  -- Datos de corte (sep..nov 2026; el backfill corre 09..12)
  -- ---------------------------------------------------------------
  -- Ana: 101h aprobadas en OCT → nov entra como T2. Nov sin registros.
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia, horas_aprobadas_dia)
  VALUES ('2026-10-05', 'Ana Lopez', 101, 101);
  -- Fern: 100h EXACTAS en oct → sigue T1 (umbral 101 inclusivo).
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia, horas_aprobadas_dia)
  VALUES ('2026-10-06', 'Fern Soto', 100, 100);

  -- TTAI por email (nov): Beto 115 → Pro; Carla 50 → T1;
  -- Dana 115 en oct (Pro) y 110 en nov (se mantiene);
  -- Eli 115 en oct (Pro) y 116 en nov (Elite);
  -- Maite (cuenta t2) 101 → su ficha T1 forzada también cierra 101;
  -- Tayron por el email SEMILLA 101; Fihama (cuenta2) 101.
  INSERT INTO public.equipo_tier2_daily (email, nombre, fecha, approved_hours) VALUES
    ('beto@t2.com',        'Beto',   '2026-11-10', 115),
    ('carla@t2.com',       'Carla',  '2026-11-11', 50),
    ('dana@t2.com',        'Dana',   '2026-10-12', 115),
    ('dana@t2.com',        'Dana',   '2026-11-12', 110),
    ('eli@t2.com',         'Eli',    '2026-10-13', 115),
    ('eli@t2.com',         'Eli',    '2026-11-13', 116),
    ('maite.t2@t2.com',    'Maite',  '2026-11-14', 101),
    ('yoscarymata09@gmail.com', 'Tayron', '2026-11-15', 101),
    ('fihama2@t2.com',     'Fihama', '2026-11-16', 101);

  -- Ajustes de nov: Gina 6h (suma) · Hugo solo DÓLARES (dato sin horas).
  INSERT INTO public.ajustes_manuales
    (nombre, ajuste_manual_monto, ajuste_manual_dolares, ajuste_manual_concepto, ajuste_manual_fecha)
  VALUES
    ('Gina Solis', 6, 0,   'ajuste nov', '2026-11-15'),
    ('Hugo Vera',  100, 5, 'rollover dolares', '2026-11-16');
`);

// ---------------------------------------------------------------------------
// 1) Aplicar la migración la PRIMERA vez (incluye el backfill).
// ---------------------------------------------------------------------------
try {
  await db.exec(sql);
  check(true, "migración aplicada (1ª vez, con backfill)");
} catch (e) {
  check(false, `migración aplicada (1ª vez): ${e.message}`);
  console.log(e);
  process.exit(1);
}

const fila = async (mes, nombre) => {
  const r = await db.query(
    `SELECT tier, rango, tier_base, horas_cierre, con_datos
       FROM public.podio_tier_mes WHERE mes = $1 AND nombre_norm = public._byp_norm(unaccent($2))`,
    [mes, nombre]
  );
  return r.rows[0] ?? null;
};
const es = (f, tier, rango) => !!f && f.tier === tier && f.rango === rango;
const ver = async (mes, nombre, tier, rango, msg) => {
  const f = await fila(mes, nombre);
  check(es(f, tier, rango),
    `${msg} → ${mes} ${nombre} = ${tier}/${rango}` +
    (f ? ` (obtenido ${f.tier}/${f.rango}, base=${f.tier_base}, horas=${f.horas_cierre}, datos=${f.con_datos})` : " (SIN FILA)"));
  return f;
};

// ---------------------------------------------------------------------------
// 2) Cadena de transiciones
// ---------------------------------------------------------------------------
await ver("2026-10", "Ana Lopez", 1, "base", "Ana oct: sin previa → semilla roster T1");
await ver("2026-11", "Ana Lopez", 2, "base", "Ana nov: cierra 101h en oct → T2");
await ver("2026-12", "Ana Lopez", 2, "base", "Ana dic: nov sin datos → conserva T2");

await ver("2026-11", "Fern Soto", 1, "base", "Fern nov: 100h exactas NO promueven");
await ver("2026-12", "Fern Soto", 1, "base", "Fern dic: sigue T1");

const beto = await ver("2026-12", "Beto Ruiz", 2, "pro", "Beto dic: cierra 115h → PRO");
check(beto && Number(beto.horas_cierre) === 115 && beto.con_datos === true,
  `Beto: horas_cierre = 115 y con_datos = true (obtenido ${beto?.horas_cierre}/${beto?.con_datos})`);

await ver("2026-12", "Carla Diaz", 1, "base", "Carla dic: 50h → vuelve a T1");
await ver("2026-11", "Dana Perez", 2, "pro", "Dana nov: 115h en oct → PRO");
await ver("2026-12", "Dana Perez", 2, "pro", "Dana dic: 110h → se mantiene PRO (sticky)");
await ver("2026-12", "Eli Mora", 2, "elite", "Eli dic: Pro con 116h → ELITE");

const maiteT1 = await ver("2026-12", "Maite Lorena Chacon Macias", 2, "base",
  "Maite ficha T1: cierra 101h vía la cuenta T2 (subset de tokens)");
check(maiteT1 && maiteT1.tier_base === 2,
  `Maite ficha T1: tier_base = 2 por esTier2Forzado (obtenido ${maiteT1?.tier_base})`);
await ver("2026-12", "Maite chacon", 2, "base", "Maite ficha T2: su cuenta cierra 101h");

await ver("2026-12", "Tayron Alvarez Mata", 2, "base",
  "Tayron: 101h TTAI por el email SEMILLA de getEmailsAdicionales");
await ver("2026-12", "Fihama Rosa Villarroel", 2, "base",
  "Fihama ficha T1: 101h vía la fila T2 pareada");
await ver("2026-12", "Fihama Villarroel", 2, "base", "Fihama ficha T2: 101h");

const rocco = await ver("2026-12", "Rocco Vega", 2, "base",
  "Rocco: T2 sin ningún dato → identidad del roster");
check(rocco && rocco.con_datos === false && rocco.horas_cierre === null,
  `Rocco: con_datos = false y horas_cierre = NULL (obtenido ${rocco?.con_datos}/${rocco?.horas_cierre})`);

const gina = await ver("2026-12", "Gina Solis", 1, "base", "Gina: ajuste de 6h en nov");
check(gina && Number(gina.horas_cierre) === 6 && gina.con_datos === true,
  `Gina: horas_cierre = 6 y con_datos = true (obtenido ${gina?.horas_cierre}/${gina?.con_datos})`);

const hugo = await ver("2026-12", "Hugo Vera", 1, "base",
  "Hugo: ajuste solo en DÓLARES → dato sin horas → T2 cae a T1");
check(hugo && hugo.con_datos === true && Number(hugo.horas_cierre) === 0,
  `Hugo: con_datos = true pero horas_cierre = 0 (obtenido ${hugo?.con_datos}/${hugo?.horas_cierre})`);

// ---------------------------------------------------------------------------
// 3) RPC de lectura
// ---------------------------------------------------------------------------
const rpc = await db.query(
  `SELECT mes, nombre, tier, rango FROM public.get_podio_tier_mes('2026-11', '2026-12') ORDER BY mes, nombre`
);
const filasNovDic = rpc.rows;
check(filasNovDic.length > 0 && filasNovDic.every(r => r.mes === "2026-11" || r.mes === "2026-12"),
  `get_podio_tier_mes(2026-11..2026-12) devuelve solo esos meses (${filasNovDic.length} filas)`);
const sinRango = await db.query(`SELECT * FROM public.get_podio_tier_mes(NULL, '2026-10')`);
check(sinRango.rows.every(r => r.mes <= "2026-10"),
  "get_podio_tier_mes con p_desde NULL funciona");

// RPC de ajustes: p_mes filtra el mes pedido; sin args sigue con el corriente.
const ajNov = await db.query(`SELECT nombre FROM public.get_podio_ajustes_manuales(NULL, '2026-11') ORDER BY nombre`);
check(ajNov.rows.length === 2,
  `get_podio_ajustes_manuales(p_mes='2026-11') devuelve los 2 ajustes de nov (${ajNov.rows.length})`);
const ajGina = await db.query(
  `SELECT nombre FROM public.get_podio_ajustes_manuales('Gina Solis', '2026-11')`);
check(ajGina.rows.length === 1 && ajGina.rows[0].nombre === "Gina Solis",
  "get_podio_ajustes_manuales(p_nombre, p_mes) filtra persona Y mes");
const ajGinaSinMes = await db.query(
  `SELECT nombre FROM public.get_podio_ajustes_manuales('Gina Solis')`);
check(ajGinaSinMes.rows.length === 0,
  "get_podio_ajustes_manuales(p_nombre) sin p_mes sigue comportándose como antes (mes corriente)");
const ajDic = await db.query(`SELECT nombre FROM public.get_podio_ajustes_manuales()`);
check(ajDic.rows.length === 0,
  "get_podio_ajustes_manuales() sin args = mes corriente (dic: 0 ajustes)");

// ---------------------------------------------------------------------------
// 4) Aplicar la migración una SEGUNDA vez: debe ser idempotente.
// ---------------------------------------------------------------------------
try {
  await db.exec(sql);
  check(true, "migración aplicada (2ª vez, idempotente)");
} catch (e) {
  check(false, `migración aplicada (2ª vez): ${e.message}`);
  console.log(e);
}

const beto2 = await fila("2026-12", "Beto Ruiz");
check(es(beto2, 2, "pro"),
  `tras re-aplicar, Beto sigue PRO (obtenido ${beto2?.tier}/${beto2?.rango})`);

console.log(failed ? "\nRESULTADO: HAY FALLOS" : "\nRESULTADO: TODO CORRECTO");
process.exit(failed ? 1 : 0);
