/**
 * Prueba la migracion 00064 (vincular equipo_empowerlink con el pago) en
 * PGlite, con el esquema minimo necesario.
 *
 * Se prueban los tres bugs que esta migracion puede tener y que en produccion
 * serian silenciosos:
 *
 *   1. ORDEN DE TRIGGERS. Si `trg_zz_equipo_pago_ensure` no quedara entre
 *      `trg_sync_...suppervisot_id` y `validate_equipo_recruit_match`, o no se
 *      veria el `suppervisot_id` resuelto, o `NEW.id` se quedaria sin validar.
 *      Se verifica insertando con `supervisor` en TEXTO (que es como llega de
 *      verdad) y comprobando que `id` quedo puesto.
 *
 *   2. MATCH DE NOMBRE. Se insertan los dos casos reales del repo: nombre legal
 *      completo en equipo y nombre corto en recruits, en las DOS direcciones
 *      (recruit ⊆ equipo y equipo ⊆ recruit).
 *
 *   3. QUE NO SE INFLEN LAS METRICAS. get_leaderboard y get_public_metrics no
 *      deben contar las filas `origen = 'equipo'`.
 *
 * Ademas se comprueba el caso "Sin supervisor" (suppervisot_id NULL), que es el
 * mas numeroso del equipo real: 38 de 165 filas.
 */
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

// PGlite arrastra el binario WASM entero en el stack de cada error de SQL. Se
// intercepta para que un fallo se lea en una linea y no vacie la sesion.
const linea = (e) => String((e && e.message) || e).split("\n")[0];
process.on("unhandledRejection", (e) => {
  console.error("\nERROR SQL: " + linea(e));
  process.exit(1);
});

const MIGRATION = "supabase/migrations/20241003000064_equipo_empowerlink_pago_vinculo.sql";
const sql = fs.readFileSync(new URL(`../${MIGRATION}`, import.meta.url), "utf8");

let fallos = 0;
const check = (cond, label, extra = "") => {
  console.log(`${cond ? "  ok  " : "  FAIL"} - ${label}${extra ? " -> " + extra : ""}`);
  if (!cond) fallos++;
};

const db = await PGlite.create();

// --- Esquema minimo: solo lo que la migracion y sus triggers tocan ----------
await db.exec(`
  CREATE TABLE public.recruiters (id uuid PRIMARY KEY, full_name text, alias text, sup_name text);
  CREATE TABLE public.recruits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name text NOT NULL,
    phone_model text NOT NULL DEFAULT 'unknown',
    status text NOT NULL DEFAULT 'pending',
    recruiter_id uuid,
    refer_id uuid,
    cid uuid,
    estado text,
    municipio text,
    whatsapp text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  -- search_recruits en produccion devuelve SOLO (id, full_name) con LIMIT 10.
  -- Se replica esa firma exacta: CREATE OR REPLACE no puede cambiar el tipo de
  -- retorno de una funcion existente, y si la migracion no coincide Postgres
  -- aborta la migracion COMPLETA. Este fixture es lo que lo detecta.
  CREATE FUNCTION public.search_recruits(p_query text)
    RETURNS TABLE(id uuid, full_name text)
    LANGUAGE sql SECURITY DEFINER SET search_path = 'public'
    AS 'SELECT r.id, r.full_name FROM public.recruits r WHERE 1=0 LIMIT 10';
  CREATE TABLE public.agents (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text);
  CREATE TABLE public.global_settings (id int PRIMARY KEY DEFAULT 1, total_spots int);
  INSERT INTO public.global_settings (id, total_spots) VALUES (1, 500);
  INSERT INTO public.recruiters (id, full_name) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Francisco Campos'),
    ('22222222-2222-2222-2222-222222222222', 'Daniela Paez');

  -- recruit_payment_methods tal cual esta en produccion (00049), incluidas sus
  -- dos triggers: el de gen_payment_token y el que congela al escribir el
  -- binance_id.
  -- PGlite no trae gen_random_bytes (si, en Supabase), asi que el token de
  -- prueba se arma con dos md5: mismo largo (64 hex) que el real, que es lo
  -- que el test necesita medir.
  CREATE FUNCTION public.gen_payment_token() RETURNS text LANGUAGE sql VOLATILE
    AS 'SELECT md5(random()::text) || md5(random()::text)';
  CREATE TABLE public.recruit_payment_methods (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recruit_id uuid NOT NULL UNIQUE REFERENCES public.recruits(id) ON DELETE CASCADE,
    full_name text, id_number text, email text,
    method text NOT NULL DEFAULT 'binance',
    binance_id text,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','submitted','skipped')),
    skipped boolean NOT NULL DEFAULT false,
    locked boolean NOT NULL DEFAULT false,
    locked_at timestamptz,
    locked_by uuid,
    payment_token text NOT NULL DEFAULT public.gen_payment_token(),
    payment_token_used_at timestamptz,
    payment_token_rotated_at timestamptz,
    source text NOT NULL DEFAULT 'apply',
    recruiter_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE FUNCTION public.set_payment_methods_locked() RETURNS trigger LANGUAGE plpgsql AS $fn$
  BEGIN NEW.locked := true; NEW.locked_at := now(); RETURN NEW; END $fn$;
  CREATE TRIGGER payment_methods_locked BEFORE INSERT OR UPDATE OF binance_id
    ON recruit_payment_methods FOR EACH ROW EXECUTE FUNCTION public.set_payment_methods_locked();

  -- equipo_empowerlink con SUS triggers reales, para que el orden se pruebe.
  CREATE TABLE public.equipo_empowerlink (
    nombre text, horas_aprobadas text, no_aprobadas text, supervisor text, flag text,
    suppervisot_id uuid, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
    id uuid, estado text, fuente text, participante_id text, correo_institucional text
  );
  CREATE FUNCTION public.sync_equipo_empowerlink_suppervisot_id() RETURNS trigger
    LANGUAGE plpgsql AS $fn$
  BEGIN
    BEGIN NEW.suppervisot_id := NEW.supervisor::uuid;
    EXCEPTION WHEN OTHERS THEN NEW.suppervisot_id := NULL; END;
    RETURN NEW;
  END $fn$;
  CREATE TRIGGER trg_sync_equipo_empowerlink_suppervisot_id
    BEFORE INSERT OR UPDATE OF supervisor ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.sync_equipo_empowerlink_suppervisot_id();

  -- El validador REAL de produccion (00049 lo creo en el dashboard).
  CREATE FUNCTION public.validate_equipo_recruit_match() RETURNS trigger
    LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
  DECLARE rr uuid;
  BEGIN
    IF NEW.id IS NULL THEN RETURN NEW; END IF;
    SELECT r.recruiter_id INTO rr FROM public.recruits r WHERE r.id = NEW.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'El id seleccionado no existe en public.recruits'; END IF;
    IF NEW.suppervisot_id IS DISTINCT FROM rr THEN
      RAISE EXCEPTION 'El recruit seleccionado no pertenece al recruiter_id/suppervisot_id de esta fila';
    END IF;
    RETURN NEW;
  END $fn$;
  CREATE TRIGGER validate_equipo_recruit_match_trigger
    BEFORE INSERT OR UPDATE OF id, suppervisot_id ON public.equipo_empowerlink
    FOR EACH ROW EXECUTE FUNCTION public.validate_equipo_recruit_match();
`);

// --- La migracion bajo prueba ----------------------------------------------
await db.exec(sql);
console.log("migracion 00064 aplicada\n");

// --- 1. Match de nombre en las DOS direcciones ------------------------------
console.log("Normalizacion");
const nrm = await db.query(`SELECT
  public._byp_pago_norm('Asesor Comercial 012')          AS n_mayus,
  public._byp_pago_norm('José Páez')                     AS n_acentos,
  public._byp_pago_norm('D''alto')                       AS apostrofe,
  public._byp_pago_norm('  Ana   María  ')               AS n_espacios,
  public._byp_es_placeholder('Asesor Comercial 012')      AS n_ph,
  public._byp_es_placeholder('Asesor Comercial')         AS n_ph_sin_numero`);
check(nrm.rows[0].n_mayus === "asesor comercial 012",
  "las MAYUSCULAS sobreviven a la normalizacion (lower va ANTES del replace)",
  JSON.stringify(nrm.rows[0].n_mayus));
check(nrm.rows[0].n_acentos === "jose paez", "acentos fuera", JSON.stringify(nrm.rows[0].n_acentos));
check(nrm.rows[0].n_espacios === "ana maria", "espacios colapsados", JSON.stringify(nrm.rows[0].n_espacios));
check(nrm.rows[0].n_ph === true, "detecta el placeholder con numero");
check(nrm.rows[0].n_ph_sin_numero === false,
  "NO marca como placeholder un nombre sin numero",
  "valor=" + JSON.stringify(nrm.rows[0].n_ph_sin_numero) + " tipo=" + typeof nrm.rows[0].n_ph_sin_numero);

console.log("\nMatch de nombre");
await db.exec(`
  -- recruit CORTO ⊂ equipo LEGAL COMPLETO (caso real: "José Gamez Gamez")
  INSERT INTO public.recruits (id, full_name, recruiter_id) VALUES
    ('a1111111-1111-1111-1111-111111111111', 'José Gamez', '11111111-1111-1111-1111-111111111111');
  -- equipo CORTO ⊂ recruit LARGO (caso real: "Emily Herrera Mejias")
  INSERT INTO public.recruits (id, full_name, recruiter_id) VALUES
    ('a2222222-2222-2222-2222-222222222222', 'Emily Herrera Mejias', '22222222-2222-2222-2222-222222222222');
`);

const jose = await db.query(`SELECT public._byp_match_nombre('José Gamez Gamez', '11111111-1111-1111-1111-111111111111') AS id`);
check(jose.rows[0].id === "a1111111-1111-1111-1111-111111111111",
  "recruit corto dentro del nombre legal del equipo", jose.rows[0].id);

const emily = await db.query(`SELECT public._byp_match_nombre('Emily Herrera Mejias', '22222222-2222-2222-2222-222222222222') AS id`);
check(emily.rows[0].id === "a2222222-2222-2222-2222-222222222222",
  "nombre corto del equipo dentro del recruit largo", emily.rows[0].id);

const nulo = await db.query(`SELECT public._byp_match_nombre('No Existe Nadie', NULL) AS id`);
check(nulo.rows[0].id === null, "sin coincidencia devuelve NULL");

// Acentos y signos no deben impedir el cruce.
const acento = await db.query(`SELECT public._byp_match_nombre('Nicole Cesin Cesín', NULL) AS id`);
check(acento.rows[0].id === null, "sin recruit, NULL (control)");

// --- 2. El TRIGGER en INSERT: orden + fila de pago + id ----------------------
console.log("\nTrigger en INSERT");
// Se inserta como llega de verdad: supervisor en TEXTO. Si el trigger corriera
// antes de trg_sync_..., veria suppervisot_id = NULL y crearia el recruit con
// recruiter_id NULL, y luego el validador lo recharazaria.
const ins = await db.query(
  `INSERT INTO public.equipo_empowerlink (nombre, supervisor)
   VALUES ('José Gamez Gamez', '11111111-1111-1111-1111-111111111111')
   RETURNING id, suppervisot_id`);
check(ins.rows[0].id === "a1111111-1111-1111-1111-111111111111",
  "el INSERT reutiliza el recruit existente y deja NEW.id puesto", String(ins.rows[0].id));
check(ins.rows[0].suppervisot_id === "11111111-1111-1111-1111-111111111111",
  "suppervisot_id quedo resuelto del texto antes de que corriera el trigger");

// Miembro NUEVO, sin recruit: el trigger debe crear recruit + fila de pago.
const nuevo = await db.query(
  `INSERT INTO public.equipo_empowerlink (nombre, supervisor)
   VALUES ('Persona Inventada Nueva', '22222222-2222-2222-2222-222222222222')
   RETURNING id`);
check(nuevo.rows[0].id !== null, "miembro nuevo: el trigger creo el recruit y lo vinculo");

const pago = await db.query(
  `SELECT source, status, method, payment_token FROM public.recruit_payment_methods WHERE recruit_id = $1`,
  [nuevo.rows[0].id]);
check(pago.rows.length === 1, "miembro nuevo: se creo UNA fila de pago");
check(pago.rows[0].source === "equipo", "la fila de pago queda marcada source='equipo'", pago.rows[0].source);
check(typeof pago.rows[0].payment_token === "string" && pago.rows[0].payment_token.length === 64,
  "la fila de pago tiene payment_token (eso es lo que forma el link)",
  String(pago.rows[0].payment_token).length + " chars");

// El recruit sintetico no debe tener whatsapp: si lo tuviera,
// sync_formulario_aitrainer_on_recruits podria borrar su lead del Pool.
const sinc = await db.query(`SELECT origen, whatsapp, phone_model FROM public.recruits WHERE id = $1`, [nuevo.rows[0].id]);
check(sinc.rows[0].origen === "equipo", "el recruit sintetico queda origen='equipo'", sinc.rows[0].origen);
check(sinc.rows[0].whatsapp === null, "el recruit sintetico NO tiene whatsapp (no borra leads del Pool)");

// --- 3. Placeholders -------------------------------------------------------
console.log("\nPlaceholders");
const ph = await db.query(
  `INSERT INTO public.equipo_empowerlink (nombre, supervisor)
   VALUES ('Asesor Comercial 012', '11111111-1111-1111-1111-111111111111')
   RETURNING id`);
check(ph.rows[0].id === null, "Asesor Comercial 012 no recibe recruit ni link");
const phRec = await db.query(`SELECT count(*) AS n FROM public.recruits WHERE full_name = 'Asesor Comercial 012'`);
check(phRec.rows[0].n === 0, "no se creo recruit para el placeholder");

// --- 4. "Sin supervisor" (el caso mas numeroso del equipo real) ------------
console.log("\nSin supervisor (suppervisot_id NULL)");
const sinSup = await db.query(
  `INSERT INTO public.equipo_empowerlink (nombre, supervisor)
   VALUES ('Agente Sin Supervisor', 'Sin supervisor')
   RETURNING id, suppervisot_id`);
check(sinSup.rows[0].id !== null, "con 'Sin supervisor' tambien se crea el recruit y el link");
check(sinSup.rows[0].suppervisot_id === null, "suppervisot_id quedo NULL");
const sinSupRec = await db.query(`SELECT recruiter_id FROM public.recruits WHERE id = $1`, [sinSup.rows[0].id]);
check(sinSupRec.rows[0].recruiter_id === null,
  "el recruit tambien recruiter_id NULL: es lo unico que el validador acepta");

// --- 5. LAS METRICAS NO SE INFLAN ----------------------------------------
console.log("\nMetricas de candidatos");
await db.exec(`
  -- Candidatos reales, para tener una base contra la que comparar.
  INSERT INTO public.recruits (id, full_name, recruiter_id, origen) VALUES
    ('b1111111-1111-1111-1111-111111111111', 'Candidato Real Uno', '11111111-1111-1111-1111-111111111111', 'apply'),
    ('b2222222-2222-2222-2222-222222222222', 'Candidato Real Dos', '11111111-1111-1111-1111-111111111111', 'apply');
`);
const lb = await db.query(`SELECT * FROM public.get_leaderboard()`);
const francisco = lb.rows.find((r) => r.recruiter_name === "Francisco Campos");
// El conteo esperado se calcula desde la propia tabla, no a mano: lo que se
// quiere comprobar es que get_leaderboard ignorE origen='equipo', no que el
// numero sea uno en concreto (los candidatos reales de la prueba son 3).
const esperados = await db.query(
  `SELECT count(*)::int AS n FROM public.recruits
    WHERE recruiter_id = '11111111-1111-1111-1111-111111111111'
      AND COALESCE(origen,'apply') <> 'equipo'`);
check(Number(francisco.recruit_count) === esperados.rows[0].n,
  "get_leaderboard cuenta SOLO los candidatos reales, no a los agentes de su equipo",
  `recruit_count=${francisco.recruit_count} esperado=${esperados.rows[0].n}`);

// Y que exista de verdad un agente sintetico de Francisco que NO se cuenta.
const agente = await db.query(
  `INSERT INTO public.equipo_empowerlink (nombre, supervisor)
   VALUES ('Sintetico De Francisco', '11111111-1111-1111-1111-111111111111')
   RETURNING id`);
const lbTras = await db.query(`SELECT * FROM public.get_leaderboard()`);
const fc = lbTras.rows.find((r) => r.recruiter_name === "Francisco Campos");
check(Number(fc.recruit_count) === esperados.rows[0].n,
  "agregar un miembro sintetico a su equipo NO mueve el leaderboard",
  `recruit_count=${fc.recruit_count}`);

const daniela = lb.rows.find((r) => r.recruiter_name === "Daniela Paez");
check(daniela.recruit_count === 1n || daniela.recruit_count === 1,
  "y tampoco cuenta al miembro sintetico que se creo para el equipo",
  "recruit_count=" + daniela.recruit_count);

const met = await db.query(`SELECT public.get_public_metrics() AS m`);
check(met.rows[0].m.total_recruits === 4,
  "get_public_metrics.total_recruits excluye las filas origen='equipo'",
  "total_recruits=" + met.rows[0].m.total_recruits);

const podio = await db.query(`SELECT count(*) AS n FROM public.get_podio_recruits()`);
check(podio.rows[0].n === 4, "get_podio_recruits no lista agentes fantasma",
  "filas=" + podio.rows[0].n);

// La firma de search_recruits no puede cambiar: si la migracion la redeclara con
// otro RETURNS TABLE, Postgres aborta la migracion entera. Poder consultarla y
// recibir 2 columnas prueba que el CREATE OR REPLACE fue aceptado tal cual.
const sr = await db.query(`SELECT * FROM public.search_recruits('a')`);
check(sr.fields.length === 2 && sr.fields[0].name === "id" && sr.fields[1].name === "full_name",
  "search_recruits conserva su firma original (id, full_name)",
  sr.fields.map((f) => f.name).join(","));

// --- 6. El BACKFILL escribe los ids (no se limita a crear filas) ------------
// Este es el bug que mas costa: el filtro del UPDATE era `WHERE id = r.id`, y
// como `id` esta en NULL en la mayoria de las filas, `WHERE id = NULL` no
// matchea nada. El bloque terminaba sin escribir un solo id y SIN DAR ERROR, que
// es la forma mas peligrosa de fallar. Se comprueba con filas reales de
// equipo_empowerlink que todavia no tienen id.
console.log("\nBackfill de filas existentes");
await db.exec(`
  -- Primero el recruit del recruiter QUE NO es el supervisor de la fila. Si se
  -- insertara despues, el trigger no lo veria y crearia uno sintetico en su
  -- lugar, que es justamente el caso que NO se quiere probar aqui.
  INSERT INTO public.recruits (id, full_name, recruiter_id) VALUES
    ('c1111111-1111-1111-1111-111111111111', 'Persona Del Supervisor Desalineado', '22222222-2222-2222-2222-222222222222');
`);
await db.exec(`
  INSERT INTO public.equipo_empowerlink (nombre, supervisor, id, participante_id) VALUES
    ('Jose Gamez Gamez', '11111111-1111-1111-1111-111111111111', NULL, 'part-001'),
    ('Emily Herrera Mejias', '22222222-2222-2222-2222-222222222222', NULL, 'part-002');
`);
await db.exec(`
  -- El caso del rechazo: el recruit existe pero es de otro recruiter. Se
  -- desactiva el trigger solo para este INSERT porque al dispararse el propio
  -- trigger ya haria fallar el INSERT (que es el comportamiento correcto en
  -- vivo); lo que se quiere probar es que el BACKFILL no aborte.
  ALTER TABLE public.equipo_empowerlink DISABLE TRIGGER trg_zz_equipo_pago_ensure;
  INSERT INTO public.equipo_empowerlink (nombre, supervisor, id, participante_id) VALUES
    ('Persona Del Supervisor Desalineado', '11111111-1111-1111-1111-111111111111', NULL, 'part-003');
  ALTER TABLE public.equipo_empowerlink ENABLE TRIGGER trg_zz_equipo_pago_ensure;
`);
await db.exec(sql); // segunda pasada = el backfill

const filled = await db.query(
  `SELECT participante_id, id FROM public.equipo_empowerlink
    WHERE participante_id IN ('part-001','part-002','part-003') ORDER BY participante_id`);
check(filled.rows[0].id === "a1111111-1111-1111-1111-111111111111",
  "el backfill escribio id en la fila que ya tenia recruit", String(filled.rows[0].id));
check(filled.rows[1].id === "a2222222-2222-2222-2222-222222222222",
  "el backfill escribio id cruzando nombre corto del equipo con recruit largo",
  String(filled.rows[1].id));
check(filled.rows[2].id === null,
  "el backfill NO forzo id donde el validador lo rechaza (otro recruiter)",
  String(filled.rows[2].id));

// Y que el rechazo de una fila no haya impedido el resto del backfill: tiene
// que haber creado la fila de pago de la que si.
const pagoOk = await db.query(
  `SELECT count(*)::int AS n FROM public.recruit_payment_methods
    WHERE recruit_id = 'a1111111-1111-1111-1111-111111111111'`);
check(pagoOk.rows[0].n === 1, "y la fila de pago quedo creada pese al rechazo de la otra");

// --- 7. Idempotencia -------------------------------------------------------
console.log("\nIdempotencia");
const antes = await db.query(`SELECT count(*) AS n FROM public.recruit_payment_methods`);
await db.exec(sql);
const despues = await db.query(`SELECT count(*) AS n FROM public.recruit_payment_methods`);
check(antes.rows[0].n === despues.rows[0].n,
  "aplicar la migracion dos veces no duplica filas de pago",
  `${antes.rows[0].n} -> ${despues.rows[0].n}`);

console.log(fallos === 0 ? "\nRESULTADO: TODO CORRECTO" : `\nRESULTADO: ${fallos} fallo(s)`);
process.exit(fallos === 0 ? 0 : 1);