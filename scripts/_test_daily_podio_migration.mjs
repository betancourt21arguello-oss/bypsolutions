/**
 * Valida supabase/migrations/20240101000051_daily_podio_racha.sql en PGlite.
 *
 * Levanta el mundo minimo que la migracion da por hecho (unaccent, _byp_norm,
 * equipo_snapshot) y una daily_podio con la forma REAL de produccion (27
 * columnas, sin en_espera_qc) para comprobar que la migracion es ADITIVA.
 * Aplica el archivo ENTERO dos veces: la segunda no puede fallar.
 *
 * Luego carga datos de corte y verifica que el JOIN con equipo_snapshot no
 * multiplica filas, que el QC con coma decimal no rompe la vista, y que
 * get_podio_mes marca mes_cubierto=false cuando el mes arranca a mitad de mes.
 */
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const RUTA = "supabase/migrations/20240101000051_daily_podio_racha.sql";
const RUTA2 = "supabase/migrations/20240101000052_daily_podio_rpc_veridad.sql";
const sql = fs.readFileSync(RUTA, "utf8").replace(/^\uFEFF/, "");
// La 00052 reemplaza la vista y las RPC que crea la 00051, así que se aplican
// en orden: el mismo criterio que sigue `supabase db push`.
const sql2 = fs.readFileSync(RUTA2, "utf8").replace(/^\uFEFF/, "");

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
  -- preexisting de la migracion 0032
  CREATE FUNCTION public._byp_norm(s text) RETURNS text
    LANGUAGE sql IMMUTABLE AS $fn$
    SELECT trim(regexp_replace(lower(COALESCE(s,'')), '\\s+', ' ', 'g')) $fn$;
  -- PGlite no tiene los roles de Supabase: se crean para que los GRANT
  -- de la migracion no fallen (mismo truco que _test_migration_file.mjs).
  DO $do$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
      CREATE ROLE anon;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
      CREATE ROLE authenticated;
    END IF;
  END $do$;
  CREATE TABLE public.equipo_snapshot (
    fecha date NOT NULL, nombre text NOT NULL, horas_aprobadas text,
    en_espera_qc text, PRIMARY KEY (fecha, nombre));
  -- Previa de la migracion 0006: sin esto la 00052 no podria probarse.
  CREATE FUNCTION public.podio_recalcular(p_fechas date[] DEFAULT NULL)
  RETURNS TABLE(fecha_procesada date, filas_procesadas integer)
  LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
  DECLARE v_objetivo DATE; v_fechas DATE[]; v_filas INTEGER;
  BEGIN
    v_fechas := COALESCE(p_fechas, ARRAY(SELECT DISTINCT fecha FROM public.daily_podio));
    FOREACH v_objetivo IN ARRAY v_fechas LOOP
      SELECT COUNT(*) INTO v_filas FROM public.daily_podio d WHERE d.fecha = v_objetivo;
      fecha_procesada := v_objetivo; filas_procesadas := v_filas; RETURN NEXT;
    END LOOP;
  END; $fn$;
  -- Tabla ya existente con la forma REAL de produccion (27 columnas, sin
  -- en_espera_qc): la migracion debe ser aditiva sobre ella.
  CREATE TABLE public.daily_podio (
    fecha date NOT NULL, nombre text NOT NULL,
    horas_del_dia numeric(6,2) NOT NULL DEFAULT 0.0,
    horas_por_dia text, frente_al_resto text, clasificacion text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    periodo_dias integer, periodo_total_horas numeric(6,2),
    total_14d numeric(7,2), mejor_dia_14d numeric(5,2), nota_perfil text,
    suma_ventana_14d numeric(7,2), promedio_ventana_14d numeric(5,2),
    dias_con_produccion smallint, mediana_equipo_dia numeric(6,2),
    ratio_vs_mediana_dia numeric(8,2), delta_vs_mediana_dia numeric(6,2),
    rank_dia integer, total_equipo_dia numeric(9,2),
    capturado_at timestamptz NOT NULL DEFAULT now(),
    es_provisional boolean NOT NULL DEFAULT false,
    fuente text NOT NULL DEFAULT 'empowerlink_ranking',
    mediana_activa_dia numeric(6,2), ratio_vs_mediana_activa_dia numeric(8,2),
    personas_activas_dia integer,
    CONSTRAINT daily_podio_pkey PRIMARY KEY (fecha, nombre));
`);

// 1) ¿Aplica sobre la tabla preexistente? (00051 y luego 00052, en orden)
try {
  await db.exec(sql);
  await db.exec(sql2);
  check(true, "ambas migraciones aplican sobre una daily_podio ya existente");
} catch (e) {
  check(false, `no aplican: ${e.message}`);
}

// 2) ¿Idempotentes?
//    OJO: NO se puede probar la 00051 después de la 00052. La 00051 recrea la
//    vista con su forma vieja (sin horas_aprobadas_dia), y Postgres rechaza
//    con "cannot drop columns from view" al aplicarla sobre la nueva. Eso NO es
//    un defecto de esta migración: en producción cada migración corre una sola
//    vez, en orden. Lo que sí importa es que la 00052 sea re-aplicable.
try {
  await db.exec(sql2);
  check(true, "la 00052 es idempotente (segunda aplicacion sin error)");
} catch (e) {
  check(false, `la 00052 no es idempotente: ${e.message}`);
}

// 3) Las columnas de la verdad verificada existen
const col = await db.query(
  `SELECT column_name, data_type FROM information_schema.columns
   WHERE table_name='daily_podio' AND column_name IN ('en_espera_qc','horas_aprobadas_dia','fuente_verif')
   ORDER BY column_name`
);
const cols = col.rows.map((r) => r.column_name);
check(cols.includes("en_espera_qc") && cols.includes("horas_aprobadas_dia") && cols.includes("fuente_verif"),
  `columnas presentes: ${cols.join(", ")}`);

// 4) Los CHECK se agregaron
const chk = await db.query(
  `SELECT conname FROM pg_constraint WHERE conrelid='public.daily_podio'::regclass
   AND conname LIKE 'chk_daily_podio%' ORDER BY conname`
);
check(chk.rows.length === 3, `CHECKs presentes: ${chk.rows.map((r) => r.conname).join(", ")}`);

// 5) El trigger existe y no esta duplicado
const tg = await db.query(
  `SELECT count(*)::int n FROM pg_trigger
   WHERE tgrelid='public.daily_podio'::regclass AND NOT tgisinternal`
);
check(tg.rows[0].n === 1, `triggers en daily_podio: ${tg.rows[0].n} (esperado 1)`);

// 6) _byp_num con coma decimal y valores raros
const num = await db.query(
  `SELECT public._byp_num('2,1') a, public._byp_num('') b, public._byp_num(NULL) c, public._byp_num('3.5') d`
);
check(num.rows[0].a === "2.1" && Number(num.rows[0].b) === 0 && Number(num.rows[0].c) === 0
  && num.rows[0].d === "3.5",
  `_byp_num parsea coma decimal, vacio y NULL: ${JSON.stringify(num.rows[0])}`);

// 7) Datos: el mes arranca a mitad (como en produccion) y el snapshot trae QC
//    con coma decimal y el nombre con tildes/espacios distintos.
await db.exec(`
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia) VALUES
    ('2026-09-13','Wendy Samantha Lovera Hernandez', 5.0),
    ('2026-09-14','Wendy Samantha Lovera Hernandez', 4.0),
    ('2026-09-15','Wendy Samantha Lovera Hernandez', 0.0),
    ('2026-09-16','Wendy Samantha Lovera Hernandez', 6.0),
    ('2026-09-25','Wendy Samantha Lovera Hernandez', 6.0),
    ('2026-09-26','Wendy Samantha Lovera Hernandez', 0.0);
  INSERT INTO public.equipo_snapshot (fecha, nombre, horas_aprobadas, en_espera_qc) VALUES
    ('2026-09-14','Wendy  Samantha   Lovera Hernandez','9,0','2,1'),
    ('2026-09-16','Wendy Samantha Lovera Hernández','15,0','0,0'),
    -- El MISMO saldo de QC repetido en dos días consecutivos, como hace el
    -- exportador real (Brandy: 11.7 el 25 y el 26). Sumarlo daría 13.6 en vez
    -- de 6.8: ese fue un bug real que el análisis de pago destapó.
    ('2026-09-25','Wendy Samantha Lovera Hernandez','15,0','6,8'),
    ('2026-09-26','Wendy Samantha Lovera Hernandez','15,0','6,8');
`);
const qc = await db.query(
  `SELECT fecha, qc_efectivo, qc_ultima_fecha FROM public.v_daily_podio
   WHERE nombre='Wendy Samantha Lovera Hernandez' ORDER BY fecha`
);
check(qc.rows.length === 6, `la vista devuelve 6 filas (el JOIN no duplica): ${qc.rows.length}`);
// numeric(6,2) devuelve "2.10", no "2.1": se compara numéricamente.
check(Number(qc.rows[1].qc_efectivo) === 2.1,
  `el QC con coma decimal y nombre desnormalizado calza: ${qc.rows[1]?.qc_efectivo}`);
// PGlite devuelve las date como Date en zona local: se compara en UTC, que es
// como las guarda Postgres.
const qcUlt = new Date(qc.rows[0].qc_ultima_fecha).toISOString().slice(0, 10);
check(qcUlt === "2026-09-26",
  `qc_ultima_fecha se calcula sobre toda la serie, no solo el dia: ${qcUlt}`);

const v14 = await db.query(
  `SELECT fecha, ventana_14d_calculada v, dias_produccion_14d d
   FROM public.v_daily_podio ORDER BY fecha DESC LIMIT 1`
);
check(Number(v14.rows[0].v) === 21, `ventana_14d_calculada suma los 6 dias: ${v14.rows[0].v}`);
check(Number(v14.rows[0].d) === 4, `dias_produccion_14d cuenta solo dias con produccion: ${v14.rows[0].d}`);

// 8) La RPC devuelve filas y la cobertura del mes se marca incompleta.
//    get_podio_daily ahora devuelve UN jsonb (una fila) para no sufrir el corte
//    de 1000 filas de PostgREST, así que se desenvuelve.
const rpc = await db.query(`SELECT get_podio_daily(60) AS j`);
const filasRpc = rpc.rows[0].j;
check(Array.isArray(filasRpc) && filasRpc.length === 6,
  `get_podio_daily devuelve un jsonb con las 6 filas: ${Array.isArray(filasRpc) ? filasRpc.length : typeof filasRpc}`);
check(Array.isArray(filasRpc) && filasRpc[0].fecha !== undefined,
  "cada elemento del jsonb trae fecha (clave 'fecha', no 'f')");
const mes = await db.query(
  `SELECT nombre, horas_mes, horas_qc, horas_aprobadas_mes, dias_produccion, cobertura_desde, mes_cubierto, verificado
   FROM public.get_podio_mes(date_trunc('month', now())::date)`
);
check(mes.rows[0].horas_mes === "21.00", `get_podio_mes suma el mes: ${mes.rows[0].horas_mes}`);
check(mes.rows[0].mes_cubierto === false,
  `mes_cubierto=false con el mes arrancando el 13: informa, ya no bloquea el pago`);
// BUG REAL corregido: en_espera_qc es un SALDO que se repite en días
// consecutivos. Sumarlo daba 6.8 + 6.8 = 13.6 (y 23.4 para Brandy en producción).
check(Number(mes.rows[0].horas_qc) === 6.8,
  `el QC pendiente es el ULTIMO saldo, no la suma (6.8, no 13.6) -> ${mes.rows[0].horas_qc}`);

// 9) Con el dia 1 cargado, mes_cubierto debe pasar a true
await db.exec(`
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia)
  VALUES (date_trunc('month', now())::date, 'Wendy Samantha Lovera Hernandez', 1.0);`);
const mes2 = await db.query(
  `SELECT mes_cubierto FROM public.get_podio_mes(date_trunc('month', now())::date) LIMIT 1`
);
check(mes2.rows[0].mes_cubierto === true, "mes_cubierto=true cuando ya cubre el dia 1");

// 10) QC DERIVADO: con horas_aprobadas_dia, el QC sale de producción - aprobada
//     y NO de sumar el saldo del snapshot (que se repite día tras día).
await db.exec(`
  UPDATE public.daily_podio
  SET horas_aprobadas_dia = CASE
        WHEN fecha = '2026-09-25' THEN 2.0
        WHEN fecha = '2026-09-26' THEN 0.0
        ELSE horas_del_dia
      END,
      fuente_verif = now()
  WHERE fecha IN ('2026-09-25','2026-09-26');`);
const der = await db.query(
  `SELECT fecha, horas_del_dia, horas_aprobadas_dia, qc_efectivo, verificado
   FROM public.v_daily_podio WHERE fecha >= '2026-09-25' ORDER BY fecha`
);
// 25/09: produjo 6.0 de los cuales 2.0 aprobados -> 4.0 en QC (no 6.8 del snapshot)
check(Number(der.rows[0].horas_aprobadas_dia) === 2.0 && Number(der.rows[0].qc_efectivo) === 4.0,
  `el QC se deriva de la RPC: 6.0 prod - 2.0 aprob = 4.0 -> ${der.rows[0].qc_efectivo}`);
check(der.rows[0].verificado === true, "la fila verificada se marca como tal");
const mesDer = await db.query(
  `SELECT horas_qc, horas_aprobadas_mes, verificado
   FROM public.get_podio_mes(date_trunc('month', now())::date)`
);
check(Number(mesDer.rows[0].verificado) === 1, "get_podio_mes marca el mes como verificado");
check(mesDer.rows[0].horas_qc !== null && Number(mesDer.rows[0].horas_qc) <= 4.0,
  `el QC del mes usa el derivado, no la suma del snapshot -> ${mesDer.rows[0].horas_qc}`);

// 11) podio_recalcular calcula la mediana activa (la global siempre daba 0).
//     Con el fixture de una sola persona la mediana activa ES su propia hora, así
//     que el caso de 1 fila no distingue una cosa de la otra: se agregan 3
//     personas más en una fecha aparte para verificar el percentil.
await db.exec(`
  INSERT INTO public.daily_podio (fecha, nombre, horas_del_dia) VALUES
    ('2026-09-16','B', 4.0), ('2026-09-16','C', 6.0), ('2026-09-16','D', 0.0);`);
const rec = await db.query(`SELECT * FROM public.podio_recalcular(ARRAY['2026-09-16']::date[])`);
const med = await db.query(
  `SELECT
     (SELECT count(*)::int FROM public.daily_podio WHERE fecha='2026-09-16' AND mediana_activa_dia IS NOT NULL) con_med,
     (SELECT min(mediana_activa_dia)::numeric FROM public.daily_podio WHERE fecha='2026-09-16' AND mediana_activa_dia IS NOT NULL) med_activa,
     (SELECT min(mediana_equipo_dia)::numeric FROM public.daily_podio WHERE fecha='2026-09-16') med_global,
     (SELECT min(personas_activas_dia) FROM public.daily_podio WHERE fecha='2026-09-16') activos,
     (SELECT min(ratio_vs_mediana_activa_dia)::numeric FROM public.daily_podio
       WHERE fecha='2026-09-16' AND horas_del_dia=6.0) ratio_max
`);
// percentile_cont INTERPOLA (es el percentil continuo). El 16/09 queda con
// horas 6 (Wendy), 4 (B), 6 (C), 0 (D) -> 4 personas, 3 con producción:
//   mediana global  (p0.5 de [0,4,6,6]) = 5.0
//   mediana activa  (p0.5 de [4,6,6])   = 6.0
// Se ve el objetivo: la activa EXCLUYE el cero de quien no produjo, así que da
// un número comparable en vez de 0. Con el equipo real (60+ de 81 en cero) la
// global daba 0 todos los días y no servía para nada.
check(rec.rows.length === 1 && rec.rows[0].filas_procesadas === 4,
  `podio_recalcular reporta 4 filas procesadas: ${rec.rows[0]?.filas_procesadas}`);
check(med.rows[0].con_med === 4, `mediana_activa_dia se lleno en las 4 filas: ${med.rows[0].con_med}`);
check(Number(med.rows[0].med_activa) === 6,
  `la mediana activa (solo entre quienes produjeron) es 6.0 -> ${med.rows[0].med_activa}`);
check(Number(med.rows[0].med_global) === 5,
  `la mediana global (con el cero de quien no produjo) es 5.0 -> ${med.rows[0].med_global}`);
check(Number(med.rows[0].activos) === 3,
  `personas_activas_dia cuenta 3 de 4 personas con producción -> ${med.rows[0].activos}`);
check(Number(med.rows[0].ratio_max) === 1,
  `ratio_vs_mediana_activa_dia del mejor día = 6.0/6.0 = 1.0 -> ${med.rows[0].ratio_max}`);

console.log(failed ? "\nRESULTADO: FALLO" : "\nRESULTADO: TODO CORRECTO");
await db.close().catch(() => {});
process.exit(failed ? 1 : 0);

