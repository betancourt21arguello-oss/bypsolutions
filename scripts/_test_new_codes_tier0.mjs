// Valida supabase/migrations/20261215120000_podio_new_codes_tier0.sql en
// PGlite, encima del mundo que dejan 20261211000000 + 20261212000000.
//
// Uso: node scripts/_test_new_codes_tier0.mjs
//
// Cubre:
//   1) Tablas y alias: alias collector → ficha; ficha Bleymer creada; nivel
//      'bronce' (= Tier 0) en todas las fichas con alias.
//   2) get_podio_equipo(): las personas con alias salen tier 0; las filas
//      Tier 2 sueltas de una persona Tier 0 (Anastasia) ya no aparecen; una
//      ficha origen 'apply' con alias T0 (Barboza) SÍ aparece; el resto del
//      roster queda intacto (Tier 1 / Tier 2 forzado).
//   3) get_podio_tier_mes(): devuelve tier_base y manual.
//   4) podio_calcular_tier_mes(): Tier 0 se conserva aunque cierre con 200h
//      y manda sobre el Tier 2 forzado (Maite). Los forzados normales siguen
//      en Tier 2.
//   5) podio_set_tier_manual(..., 0): deja tier_base = 0; recalcular no pisa.
//   6) RPC New Codes: get_podio_new_codes_daily / get_podio_new_codes_mes
//      agregan accepted/pending por alias y por fecha de grabación.
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const RUTA_BASE = "supabase/migrations/20261211000000_podio_tier_mes.sql";
const RUTA_MANUAL = "supabase/migrations/20261212000000_autoactivo_tier_manual_ajustes.sql";
const RUTA_NEW = "supabase/migrations/20261215120000_podio_new_codes_tier0.sql";
const RUTA_FIX = "supabase/migrations/20261216130000_podio_tier0_alias_match_exacto.sql";
const leer = (p) => fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "");
const sqlBase = leer(RUTA_BASE);
const sqlManual = leer(RUTA_MANUAL);
const sqlNew = leer(RUTA_NEW);
const sqlFix = fs.existsSync(RUTA_FIX) ? leer(RUTA_FIX) : "";

const db = await PGlite.create();
let failed = false;
const check = (ok, msg) => {
  console.log(`${ok ? "[OK]" : "[FALLO]"} ${msg}`);
  if (!ok) failed = true;
};

await db.exec(`
  -- PGlite no trae la extensión unaccent: stub que quita los acentos del
  -- español (mismo efecto que la extensión en prod para estos datos).
  CREATE FUNCTION public.unaccent(t text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT translate(COALESCE(t, ''),
      'áàäâéèëêíìïîóòöôúùüûñçÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇ',
      'aaaaeeeeiiiioooouuuuncAAAAEEEEIIIIOOOOUUUUNC') $fn$;
  CREATE FUNCTION public._byp_norm(s text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT trim(regexp_replace(lower(COALESCE(s,'')), '\\s+', ' ', 'g')) $fn$;
  DO $do$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
  END $do$;

  -- Existe en prod (migración 20261105000001_podio_roster_links).
  CREATE FUNCTION public._podio_horas_num(p_valor text) RETURNS numeric
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT COALESCE(NULLIF(regexp_replace(replace(COALESCE(p_valor,''), ',', '.'), '[^0-9.\-]', '', 'g'), ''), '0')::numeric
  $fn$;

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
    nombre text PRIMARY KEY,
    id uuid DEFAULT gen_random_uuid(),
    email text,
    estado text,
    nivel text,
    origen text DEFAULT 'equipo',
    fuente text,
    horas_aprobadas text,
    no_aprobadas text,
    participante_id text,
    supervisor text,
    suppervisot_id uuid,
    prev_month text,
    flag text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.eod_agent_aliases (
    podio_agent text,
    minute_email text
  );
  CREATE TABLE public.podio_roster_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    podio_url text NOT NULL DEFAULT '',
    podio_agent text NOT NULL,
    tier2_email text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by text
  );
  CREATE TABLE public.equipo_tier2 (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text,
    email text,
    status text,
    horas_aprobadas text,
    no_aprobadas text,
    headmount_propio boolean DEFAULT false,
    prev_month text,
    recruiter_id uuid,
    supervisor text,
    reclutador_alias text,
    flag text,
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  -- RPC vieja de ajustes (la base la dropea).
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

  -- Stub SOLO para que la base pueda hacer su backfill. La migración nueva lo
  -- reemplaza (el test lo dropea justo antes).
  CREATE TABLE public._fixture_equipo (nombre text, tier int, email text, emails text[]);
  INSERT INTO public._fixture_equipo VALUES
    ('Luis Diaz', 2, 'luis@t2.com', NULL),
    ('Carla Gomez', 1, 'carla@x.com', NULL);
  CREATE FUNCTION public.get_podio_equipo()
  RETURNS TABLE (nombre text, tier int, email text, emails text[])
  LANGUAGE sql STABLE AS $$
    SELECT f.nombre, f.tier, f.email, f.emails FROM public._fixture_equipo f;
  $$;

  -- Roster real (subconjunto representativo de producción 2026-12-16).
  INSERT INTO public.equipo_empowerlink (nombre, email, estado, nivel, origen, fuente, horas_aprobadas, no_aprobadas) VALUES
    ('Luis Diaz',          'luis@t2.com',   'activo',   'plata',  'equipo', 'Carian', '10', '0'),
    ('Carla Gomez',        'carla@x.com',   'activo',   'plata',  'equipo', 'Carian', '20', '0'),
    ('Anastasia De La Rosa','',             'activo',   'plata',  'equipo', 'Carian', '21,3', '0'),
    ('Maite Lorena Chacon Macias','maitelch4@gmail.com','activo','plata','equipo','Carian','6,2','20,6'),
    ('María Guadalupe Ledezma Rodríguez','', 'activo',  'plata',  'equipo', 'Carian', '4,3', '0'),
    ('Nicole Rodríguez',   '',              'activo',   'plata',  'equipo', 'Daniela', '2,3', '0'),
    ('Andres Eduardo Hutchings Hernandez','', 'inactivo','plata', 'equipo', 'Carian', '5,1', '2,7'),
    ('Luis Adrián Barboza Gaviria','',      'activo',   NULL,     'apply',  'DAVID', '0', ''),
    -- Lead con nombre corto y genérico (origen apply): NO es Tier 0 aunque
    -- "maria rodriguez" sea subconjunto de "maría guadalupe ledezma rodríguez".
    ('Maria Rodriguez',    '',              'activo',   NULL,     'apply',  'lead',  '0', '0'),
    ('Asesor Comercial 001','',             'activo',   'plata',  'equipo', NULL, '0', '0'),
    ('Juan Empresa',       '',              'activo',   'plata',  'equipo', 'empresa', '0', '0');
  UPDATE public.equipo_empowerlink SET email = NULL WHERE email = '';

  INSERT INTO public.eod_agent_aliases (podio_agent, minute_email) VALUES
    ('Anastasia De La Rosa', 'anastasiadelarosa2711@hotmail.com'),
    ('María Guadalupe Ledezma Rodríguez', 'marialupitalr04@gmail.com'),
    ('Nicole Rodríguez', 'nicole.aroba.2008@gmail.com');

  -- Anastasia tiene además una cuenta Tier 2 suelta ('Anastasia De La Rosa').
  INSERT INTO public.equipo_tier2 (id, full_name, email, status) VALUES
    ('f91b8ac5-1412-412a-b491-62f4e0fd1f54', 'Anastasia De La Rosa', 'anastasiadelarosa2711@gmail.com', 'complete'),
    ('1651434b-a856-4f4e-818c-3edfd46035b9', 'Maite chacon', 'maitelch4@gmail.com', 'complete');
  -- Nicole está vinculada Tier1↔Tier2 por podio_roster_links.
  INSERT INTO public.equipo_tier2 (id, full_name, email, status) VALUES
    ('aaaaaaaa-0000-0000-0000-000000000001', 'Nicole Rodríguez', 'nicole.aroba.2008@gmail.com', 'complete');
  INSERT INTO public.podio_roster_links (podio_agent, tier2_email) VALUES
    ('Nicole Rodríguez', 'nicole.aroba.2008@gmail.com');

  -- Cierres: Nadie llega a 101h en nov; en dic la T0 (Anastasia) hace 200h.
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia, horas_aprobadas_dia) VALUES
    ('2026-11-10', 'Carla Gomez', 50, 50),
    ('2026-12-05', 'Anastasia De La Rosa', 200, 200),
    ('2026-12-05', 'Maite Lorena Chacon Macias', 50, 50),
    ('2026-12-05', 'Luis Diaz', 50, 50);
`);

try {
  await db.exec(sqlBase);
  check(true, "migración base 20261211000000 aplicada");
} catch (e) {
  check(false, `migración base: ${e.message}`);
}
try {
  await db.exec(sqlManual);
  check(true, "migración 20261212000000 aplicada");
} catch (e) {
  check(false, `migración 20261212000000: ${e.message}`);
}

// La migración nueva REEMPLAZA get_podio_equipo con 15 columnas: hay que
// soltar el stub (en prod la función real ya tiene esa firma).
await db.exec(`DROP FUNCTION IF EXISTS public.get_podio_equipo();`);

try {
  await db.exec(sqlNew);
  check(true, "migración nueva 20261215120000 aplicada");
} catch (e) {
  check(false, `migración nueva: ${e.message}`);
}
// Idempotencia: aplicar dos veces no falla.
try {
  await db.exec(sqlNew);
  check(true, "migración nueva aplicada 2ª vez (idempotente)");
} catch (e) {
  check(false, `migración nueva 2ª vez: ${e.message}`);
}

// Fix del cruce de alias (match exacto para el tier; amplio solo para ocultar
// la fila Tier 2 suelta). En prod se aplicó como migración aparte.
if (sqlFix) {
  try {
    await db.exec(sqlFix);
    check(true, "migración fix 20261216130000 aplicada");
  } catch (e) {
    check(false, `migración fix: ${e.message}`);
  }
  try {
    await db.exec(sqlFix);
    check(true, "migración fix aplicada 2ª vez (idempotente)");
  } catch (e) {
    check(false, `migración fix 2ª vez: ${e.message}`);
  }
}

// ---------------------------------------------------------------------------
// 1) Alias + ficha Bleymer + nivel bronce
// ---------------------------------------------------------------------------
const nAlias = (await db.query(`SELECT count(*)::int AS n FROM public.ttai_collector_alias`)).rows[0].n;
check(nAlias === 10, `alias New Codes cargados: 10 (-> ${nAlias})`);

const bleymer = (await db.query(
  `SELECT nombre, email, estado, nivel FROM public.equipo_empowerlink WHERE nombre = 'Bleymer Jose Amador Perdomo'`
)).rows[0];
check(!!bleymer && bleymer.estado === "activo" && bleymer.nivel === "bronce",
  `ficha Bleymer creada activa y nivel bronce -> ${JSON.stringify(bleymer)}`);

const noBronce = (await db.query(
  `SELECT nombre FROM public.equipo_empowerlink WHERE public._podio_es_tier0_nombre(nombre) AND COALESCE(nivel,'plata') <> 'bronce'`
)).rows;
check(noBronce.length === 0, `todas las fichas T0 tienen nivel bronce (pendientes: ${noBronce.length})`);

const barbozaBronce = (await db.query(
  `SELECT nivel FROM public.equipo_empowerlink WHERE nombre = 'Luis Adrián Barboza Gaviria'`
)).rows[0];
check(barbozaBronce && barbozaBronce.nivel === "bronce",
  `Barboza (origen apply) quedó nivel bronce -> ${barbozaBronce?.nivel}`);

// ---------------------------------------------------------------------------
// 2) get_podio_equipo(): Tier 0 = 0; apply con alias incluido; t2 suelto fuera
// ---------------------------------------------------------------------------
const eq = (await db.query(`SELECT * FROM public.get_podio_equipo()`)).rows;
const tierDe = (nombre) => eq.filter((r) => r.nombre === nombre).map((r) => Number(r.tier));

check(eq.filter((r) => r.nombre === "Luis Díaz").every((r) => Number(r.tier) === 2),
  `Luis Díaz sigue Tier 2 -> ${JSON.stringify(tierDe("Luis Díaz"))}`);
check(eq.filter((r) => r.nombre === "Carla Gomez").every((r) => Number(r.tier) === 1),
  `Carla Gomez sigue Tier 1 -> ${JSON.stringify(tierDe("Carla Gomez"))}`);
check(tierDe("Anastasia De La Rosa").length === 1 && tierDe("Anastasia De La Rosa")[0] === 0,
  `Anastasia: una sola fila, Tier 0 (sin la fila t2 suelta) -> ${JSON.stringify(tierDe("Anastasia De La Rosa"))}`);
check(tierDe("Luis Adrián Barboza Gaviria").length === 1 && tierDe("Luis Adrián Barboza Gaviria")[0] === 0,
  `Barboza (apply + alias) aparece y es Tier 0 -> ${JSON.stringify(tierDe("Luis Adrián Barboza Gaviria"))}`);
check(tierDe("Bleymer Jose Amador Perdomo").length === 1 && tierDe("Bleymer Jose Amador Perdomo")[0] === 0,
  `Bleymer aparece Tier 0 -> ${JSON.stringify(tierDe("Bleymer Jose Amador Perdomo"))}`);
check(tierDe("María Guadalupe Ledezma Rodríguez")[0] === 0 &&
  tierDe("Nicole Rodríguez")[0] === 0 &&
  tierDe("Maite Lorena Chacon Macias")[0] === 0 &&
  tierDe("Andres Eduardo Hutchings Hernandez")[0] === 0,
  "Ledezma, Nicole, Maite Lorena y Hutchings son Tier 0");
check(tierDe("Maite chacon").length === 0,
  `la fila Tier 2 'Maite chacon' ya no aparece como ficha aparte -> ${JSON.stringify(tierDe("Maite chacon"))}`);

// Match EXACTO para decidir el tier (el amplio solo oculta filas Tier 2 sueltas).
const mariaFlags = (await db.query(
  `SELECT public._podio_es_tier0_nombre('Maria Rodriguez') AS exacto,
          public._podio_es_tier0_nombre_amplio('Maria Rodriguez') AS amplio,
          public._podio_es_tier0_nombre_amplio('Maite chacon') AS amplio_maite`
)).rows[0];
check(mariaFlags.exacto === false && mariaFlags.amplio === true,
  `'Maria Rodriguez' NO es Tier 0 exacto (solo coincide amplio) -> ${JSON.stringify(mariaFlags)}`);
check(mariaFlags.amplio_maite === true,
  `'Maite chacon' sí coincide por tokens (oculta su fila Tier 2 suelta) -> ${JSON.stringify(mariaFlags)}`);
check(!eq.some((r) => r.nombre === "Maria Rodriguez"),
  `el lead 'Maria Rodriguez' (apply sin alias T0) no aparece en get_podio_equipo`);

const mariaNivel = (await db.query(
  `SELECT nivel FROM public.equipo_empowerlink WHERE nombre = 'Maria Rodriguez'`
)).rows[0];
check(mariaNivel && mariaNivel.nivel === null,
  `el nivel bronce puesto por el match amplio se revirtió para el lead apply -> ${JSON.stringify(mariaNivel)}`);

const mariaTierMes = (await db.query(
  `SELECT count(*)::int AS n FROM public.podio_tier_mes WHERE nombre_norm = 'maria rodriguez'`
)).rows[0];
check(mariaTierMes.n === 0,
  `el lead no tiene fila Tier 0 huérfana en podio_tier_mes -> ${JSON.stringify(mariaTierMes)}`);
check(!eq.some((r) => r.nombre === "Asesor Comercial 001") && !eq.some((r) => r.nombre === "Juan Empresa"),
  "los comerciales y las empresas siguen excluidos");

// ---------------------------------------------------------------------------
// 3) get_podio_tier_mes(): tier_base + manual
// ---------------------------------------------------------------------------
const cols = (await db.query(
  `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='podio_tier_mes'`
)).rows.map((r) => r.column_name);
check(cols.includes("manual"), "podio_tier_mes.manual existe");

const tm = await db.query(`SELECT * FROM public.get_podio_tier_mes('2026-12', '2026-12')`);
check(tm.rows.length > 0 && "tier_base" in tm.rows[0] && "manual" in tm.rows[0],
  `get_podio_tier_mes devuelve tier_base y manual -> ${tm.rows.length} filas`);

// ---------------------------------------------------------------------------
// 4) podio_calcular_tier_mes: Tier 0 se conserva y manda sobre forzado
// ---------------------------------------------------------------------------
const anaDic = (await db.query(
  `SELECT tier_base, tier, rango FROM public.podio_tier_mes WHERE mes='2026-12' AND nombre='Anastasia De La Rosa'`
)).rows[0];
check(anaDic && Number(anaDic.tier_base) === 0 && Number(anaDic.tier) === 0,
  `dic: Anastasia tier_base=0 tier=0 -> ${JSON.stringify(anaDic)}`);

const maiteDic = (await db.query(
  `SELECT tier_base, tier FROM public.podio_tier_mes WHERE mes='2026-12' AND nombre='Maite Lorena Chacon Macias'`
)).rows[0];
check(maiteDic && Number(maiteDic.tier_base) === 0 && Number(maiteDic.tier) === 0,
  `dic: Maite (forzada Tier 2) es Tier 0: el Tier 0 manda -> ${JSON.stringify(maiteDic)}`);

// 2027-01: Anastasia cerró dic con 200h. Sin la regla T0 ascendería a T2.
await db.query(`SELECT public.podio_calcular_tier_mes('2027-01')`);
const anaEne = (await db.query(
  `SELECT tier_base, tier FROM public.podio_tier_mes WHERE mes='2027-01' AND nombre='Anastasia De La Rosa'`
)).rows[0];
check(anaEne && Number(anaEne.tier) === 0, `ene-2027: Anastasia sigue Tier 0 pese a cerrar con 200h -> ${JSON.stringify(anaEne)}`);

const luisEne = (await db.query(
  `SELECT tier, rango FROM public.podio_tier_mes WHERE mes='2027-01' AND nombre='Luis Diaz'`
)).rows[0];
check(luisEne && Number(luisEne.tier) === 2, `ene-2027: Luis Díaz (forzado, sin alias) sigue Tier 2 -> ${JSON.stringify(luisEne)}`);

const carlaEne = (await db.query(
  `SELECT tier FROM public.podio_tier_mes WHERE mes='2027-01' AND nombre='Carla Gomez'`
)).rows[0];
check(carlaEne && Number(carlaEne.tier) === 1, `ene-2027: Carla sigue Tier 1 -> ${JSON.stringify(carlaEne)}`);

const bleymerDic = (await db.query(
  `SELECT tier_base, tier FROM public.podio_tier_mes WHERE mes='2026-12' AND nombre='Bleymer Jose Amador Perdomo'`
)).rows[0];
check(bleymerDic && Number(bleymerDic.tier) === 0, `dic: Bleymer tiene fila Tier 0 -> ${JSON.stringify(bleymerDic)}`);

// ---------------------------------------------------------------------------
// 5) podio_set_tier_manual Tier 0
// ---------------------------------------------------------------------------
const mesActual = (await db.query(
  `SELECT to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM') AS m`
)).rows[0].m;
await db.query(`SELECT public.podio_set_tier_manual('Carla Gomez', 0, 'base')`);
const carlaT0 = (await db.query(
  `SELECT tier_base, tier, rango, manual FROM public.podio_tier_mes WHERE mes=$1 AND nombre='Carla Gomez'`,
  [mesActual]
)).rows[0];
check(carlaT0 && Number(carlaT0.tier) === 0 && Number(carlaT0.tier_base) === 0 && carlaT0.manual === true,
  `podio_set_tier_manual(0): tier 0, tier_base 0, manual true -> ${JSON.stringify(carlaT0)}`);

await db.query(`SELECT public.podio_calcular_tier_mes($1)`, [mesActual]);
const carlaTras = (await db.query(
  `SELECT tier, tier_base, manual FROM public.podio_tier_mes WHERE mes=$1 AND nombre='Carla Gomez'`,
  [mesActual]
)).rows[0];
check(carlaTras && Number(carlaTras.tier) === 0 && carlaTras.manual === true,
  `recalcular no pisa la fila manual Tier 0 -> ${JSON.stringify(carlaTras)}`);

// Un Tier 1 manual vuelve a dejar tier_base como estaba (1).
await db.query(`SELECT public.podio_set_tier_manual('Carla Gomez', 1, 'base')`);
const carlaT1 = (await db.query(
  `SELECT tier, tier_base FROM public.podio_tier_mes WHERE mes=$1 AND nombre='Carla Gomez'`,
  [mesActual]
)).rows[0];
check(carlaT1 && Number(carlaT1.tier) === 1 && Number(carlaT1.tier_base) === 1,
  `manual Tier 1 conserva tier_base 1 -> ${JSON.stringify(carlaT1)}`);

// ---------------------------------------------------------------------------
// 6) RPC New Codes
// ---------------------------------------------------------------------------
const hoyVEraw = (await db.query(
  `SELECT to_char((now() AT TIME ZONE 'America/Caracas')::date, 'YYYY-MM-DD') AS d`
)).rows[0].d;
const hoyVE = new Date(`${hoyVEraw}T00:00:00Z`);
const d1 = new Date(hoyVE); d1.setUTCDate(d1.getUTCDate() - 2);
const d2 = new Date(hoyVE); d2.setUTCDate(d2.getUTCDate() - 1);
const ymd = (d) => d.toISOString().slice(0, 10);

await db.query(
  `INSERT INTO public.ttai_new_codes_sessions
     (id, status, hours, accepted_at, collector, collector_norm, recorded_date)
   VALUES
     ('ns_a1', 'accepted', 1.5000, now(), 'adrianbarboza90@gmail.com', 'adrianbarboza90@gmail.com', $1),
     ('ns_a2', 'accepted', 0.2500, now(), 'adrianbarboza90@gmail.com', 'adrianbarboza90@gmail.com', $1),
     ('ns_a3', 'pending',  0.7500, NULL,  'adrianbarboza90@gmail.com', 'adrianbarboza90@gmail.com', $2),
     ('ns_a4', 'accepted', 2.0000, now(), 'marialupitalr04@gmail.com', 'marialupitalr04@gmail.com', $1),
     ('ns_a5', 'pending',  1.0000, NULL,  'sin.alias@x.com',           'sin.alias@x.com',           $2),
     ('ns_vieja', 'accepted', 9.0000, now(), 'adrianbarboza90@gmail.com', 'adrianbarboza90@gmail.com', '2026-01-01')`,
  [ymd(d1), ymd(d2)]
);

const ncDailyRaw = await db.query(`SELECT public.get_podio_new_codes_daily(90) AS j`);
const ncDaily = typeof ncDailyRaw.rows[0].j === "string" ? JSON.parse(ncDailyRaw.rows[0].j) : ncDailyRaw.rows[0].j;
const filaBarbozaD1 = ncDaily.find((f) => f.nombre === "Luis Adrián Barboza Gaviria" && f.fecha === ymd(d1));
check(!!filaBarbozaD1 && Math.abs(Number(filaBarbozaD1.horas_aprobadas_dia) - 1.75) < 0.001,
  `daily: Barboza ${ymd(d1)} aceptadas = 1.75 (1.5 + 0.25) -> ${JSON.stringify(filaBarbozaD1)}`);
const filaBarbozaD2 = ncDaily.find((f) => f.nombre === "Luis Adrián Barboza Gaviria" && f.fecha === ymd(d2));
check(!!filaBarbozaD2 && Math.abs(Number(filaBarbozaD2.horas_pendientes_dia) - 0.75) < 0.001,
  `daily: Barboza ${ymd(d2)} pendientes = 0.75 -> ${JSON.stringify(filaBarbozaD2)}`);
const filaLedezma = ncDaily.find((f) => f.nombre === "María Guadalupe Ledezma Rodríguez");
check(!!filaLedezma && Math.abs(Number(filaLedezma.horas_aprobadas_dia) - 2) < 0.001,
  `daily: Ledezma aceptadas = 2 -> ${JSON.stringify(filaLedezma)}`);
const filaSinAlias = ncDaily.find((f) => f.nombre === "sin.alias@x.com");
check(!!filaSinAlias && Math.abs(Number(filaSinAlias.horas_pendientes_dia) - 1) < 0.001,
  `daily: collector sin alias sale con su correo -> ${JSON.stringify(filaSinAlias)}`);
check(!ncDaily.some((f) => f.fecha === "2026-01-01"),
  "daily: la sesión de enero queda fuera de la ventana p_dias=90");

const mesHoy = ymd(hoyVE).slice(0, 7);
const ncMes = (await db.query(`SELECT * FROM public.get_podio_new_codes_mes($1::date)`, [`${mesHoy}-01`])).rows;
const mesBarboza = ncMes.find((r) => r.nombre === "Luis Adrián Barboza Gaviria");
const esperadoMes = ymd(d1).slice(0, 7) === mesHoy && ymd(d2).slice(0, 7) === mesHoy ? 1.75 : null;
check(!!mesBarboza && Math.abs(Number(mesBarboza.horas_pendientes) - (ymd(d2).slice(0, 7) === mesHoy ? 0.75 : 0)) < 0.001,
  `mes: pendientes de Barboza en ${mesHoy} -> ${JSON.stringify(mesBarboza)}`);
if (esperadoMes !== null) {
  check(Math.abs(Number(mesBarboza.horas_aprobadas_mes) - 1.75) < 0.001,
    `mes: aceptadas de Barboza en ${mesHoy} = 1.75 -> ${mesBarboza.horas_aprobadas_mes}`);
}

console.log(failed ? "\nFALLÓ al menos una aserción" : "\nTodas las aserciones OK");
process.exit(failed ? 1 : 0);
