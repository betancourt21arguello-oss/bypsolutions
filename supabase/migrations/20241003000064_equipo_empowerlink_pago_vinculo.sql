-- ============================================================================
-- Migration: equipo_empowerlink <-> recruits <-> recruit_payment_methods
--
-- Que resuelve:
--   1. Que cada fila de public.equipo_empowerlink tenga una fila en
--      public.recruit_payment_methods con su link de pago, de modo que el
--      chip "Faltan datos de pago" (Panel > Mi equipo, portal-app) tenga a
--      que mostrar SIEMPRE algo accionable.
--   2. Que esa fila exista automaticamente en el futuro: un trigger BEFORE
--      INSERT que resuelve o crea el recruit y le crea la fila de pago.
--
-- ---------------------------------------------------------------------------
-- POR QUE EL CRUCE POR NOMBRE ES TAN DELICADO
-- ---------------------------------------------------------------------------
-- `equipo_empowerlink.nombre` guarda el NOMBRE LEGAL COMPLETO y
-- `recruits.full_name` el nombre corto que escribio el candidato:
--
--     equipo:  "José Gamez Gamez"                recruits: "José Gamez"
--     equipo:  "Nicole Cesin Cesín"              recruits: "Nicole Cesín"
--     equipo:  "Ana Cristina Izquierdo Gomez"   recruits: "Ana Izquierdo"
--     equipo:  "Emily Herrera Mejias"            recruits: "EMILY ALEXANDRA
--                                                      HERRERA MEJIAS"
--
-- O sea que el nombre del recruit puede ser un SUBCONJUNTO de tokens del
-- nombre del equipo (caso 1, 2, 3) o el nombre del equipo puede ser el
-- subconjunto (caso 4). Por eso `_byp_match_nombre` prueba las dos
-- direcciones. Con igualdad normalizada solo se cruzaban 31 de 165 filas; con
-- el match por tokens, 132.
--
-- ---------------------------------------------------------------------------
-- LA COLUMNA `origen` Y POR QUE HACE FALTA
-- ---------------------------------------------------------------------------
-- Un miembro del equipo NO es un candidato: si no esta en `recruits`, hay que
-- crearlo para poder colgarle la fila de pago (recruit_payment_methods.recruit_id
-- tiene FK a recruits, y get_payment_method hace JOIN contra esa tabla).
--
-- Estas filas se marcan `origen = 'equipo'` y se EXCLUYEN de las funciones que
-- cuentan candidatos reales, porque si no se falsearian:
--
--   get_leaderboard        -> "reclutadores", tabla de posiciones del portal
--   get_public_metrics     -> 'total_recruits', metrica PUBLICA
--   get_podio_recruits     -> el podio mostraria agentes fantasma
--
-- Sin esta columna, el leaderboard de Francisco subiria de 70 a 71 y el de
-- Carian de 24 a 27 solo por tener gente en la lista de equipo.
--
-- ---------------------------------------------------------------------------
-- ORDEN DE LOS TRIGGERS (esto es lo que mas se rompe si no se cuida)
-- ---------------------------------------------------------------------------
-- Postgres dispara los BEFORE en ORDEN ALFABETICO de nombre. En esta tabla
-- viven cuatro y el orden importa:
--
--   1. trg_set_updated_at_equipo_empowerlink
--   2. trg_sync_equipo_empowerlink_suppervisot_id   <- calcula suppervisot_id
--   3. trg_zz_equipo_pago_ensure                    <- ESTE
--   4. validate_equipo_recruit_match_trigger        <- valida recruiter
--
-- Este trigger se llama `trg_zz_...` a proposito:
--   - "trg_zz" > "trg_sync", asi que corre DESPUES del que calcula
--     `suppervisot_id` y por tanto ve el valor real (no el NULL que dejaria
--     todavia el cast de `supervisor::uuid`).
--   - "trg_zz" < "validate", asi que corre ANTES del validador y puede
--     dejar `NEW.id` ya puesto: si fuera al reves, el validador veria
--     `NEW.id IS NULL` y pasaria, pero la fila se quedaria sin vincular.
--
-- ============================================================================

SET search_path = '';
SET client_encoding = 'UTF8';

-- ----------------------------------------------------------------------------
-- 1. Normalizacion y matching
-- ----------------------------------------------------------------------------

-- Normalizacion MAS fuerte que public._byp_norm (que solo baja a minúsculas y
-- colapsa espacios). Esta quita acentos y signos, que es lo que hace el cruce
-- insensible: "José" == "Jose", "Patiño" == "Patino", "D'alto" == "d alto".
--
-- EL ORDEN DE lower() Y regexp_replace ES LO UNICO IMPORTANTE AQUI. Con
-- lower() DESPUES, las mayusculas se cuelan en el `[^a-z0-9]+` y se borran:
-- 'Asesor Comercial 012' se convierte en 'sesor omercial 012' y se pierde la
-- mayuscula inicial de cada palabra. Dentro del matching de nombres eso casi no
-- se nota (los dos lados se deforman igual y el subconjunto de tokens sigue
-- dando el mismo resultado), pero rompe cualquier comparacion por palabra
-- completa, como el detector de placeholders. Por eso lower() va PRIMERO.
CREATE OR REPLACE FUNCTION public._byp_pago_norm(t text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $fn$
  SELECT btrim(regexp_replace(
           translate(lower(COALESCE(t, '')),
             'áàäâãéèëêíìïîóòöôõúùüûñçÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇ',
             'aaaaaeeeeiiiiooooouuuuncAAAAAAEEEEIIIIOOOOOUUUUNC'),
           '[^a-z0-9]+', ' ', 'g'))
$fn$;

-- Los "Asesor Comercial 001" ... "017" son placeholders de planta, NO personas:
-- el portal ya los saca de "Mi equipo" (isAsesorComercial) y no hay a quien
-- pedirle un metodo de pago. Se reconocen aqui para no colgeles una fila de
-- recruits que inflaria las metricas de una persona que no existe.
CREATE OR REPLACE FUNCTION public._byp_es_placeholder(t text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $fn$
  SELECT public._byp_pago_norm(t) ~ '^asesor comercial [0-9]+$'
$fn$;

-- Devuelve el recruits.id que corresponde a un nombre de equipo, o NULL.
--
-- Prioridad de candidatos:
--   a) Los que ademas son del mismo recruiter que el supervisor de la fila.
--      No es una preferencia: es lo que EXIGE validate_equipo_recruit_match,
--      asi que elegir por nombre a uno de otro recruiter garantiza que el
--      UPDATE posterior va a ser rechazado.
--   b) A igualdad de eso, el nombre normalizado mas largo: para
--      "Mariangel Gabriela Espejo Moreno" es mejor candidato
--      "Marianny Gabriela Bejarano Moreno" que "Marica Gabriela", que comparte
--      tokens sueltos sin ser la misma persona.
CREATE OR REPLACE FUNCTION public._byp_match_nombre(p_nombre text, p_supervisor uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
  WITH e AS (
    SELECT public._byp_pago_norm(p_nombre) AS norm,
           string_to_array(public._byp_pago_norm(p_nombre), ' ') AS tok
  ), c AS (
    SELECT r.id, r.recruiter_id, public._byp_pago_norm(r.full_name) AS norm,
           string_to_array(public._byp_pago_norm(r.full_name), ' ') AS tok,
           -- Los tokens del recruit dentro de los del equipo.
           (SELECT count(*) FROM unnest(string_to_array(public._byp_pago_norm(r.full_name), ' ')) t
             WHERE t = ANY (e.tok)) AS dentro,
           -- Los tokens del equipo dentro de los del recruit.
           (SELECT count(*) FROM unnest(e.tok) t
             WHERE t = ANY (string_to_array(public._byp_pago_norm(r.full_name), ' '))) AS fuera
    FROM public.recruits r, e
    WHERE public._byp_pago_norm(r.full_name) <> ''
      AND (e.tok IS NOT NULL)
  )
  SELECT id FROM c
  WHERE (dentro = array_length(tok, 1) AND fuera > 0)   -- recruit ⊆ equipo
     OR (fuera = array_length((SELECT tok FROM e), 1))  -- equipo ⊆ recruit
  ORDER BY (recruiter_id IS NOT DISTINCT FROM p_supervisor) DESC,
           length(norm) DESC,
           id
  LIMIT 1
$fn$;

-- ----------------------------------------------------------------------------
-- 2. La columna `origen` en recruits
-- ----------------------------------------------------------------------------
-- DEFAULT 'apply' y no solo el UPDATE de abajo: sin default, cualquier
-- INSERT futuro que no mencione `origen` deja la columna en NULL, y el
-- COALESCE(...,'apply') de las funciones de metricas lo contaria como
-- candidato. Con el default nunca queda NULL y el COALESCE es solo una red de
-- seguridad para filas que ya existieran.
ALTER TABLE public.recruits ADD COLUMN IF NOT EXISTS origen text DEFAULT 'apply';
UPDATE public.recruits SET origen = 'apply' WHERE origen IS NULL;

DO $mig$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'recruits_origen_check'
       AND conrelid = 'public.recruits'::regclass
  ) THEN
    ALTER TABLE public.recruits
      ADD CONSTRAINT recruits_origen_check
      CHECK (origen IN ('apply', 'equipo', 'migracion'));
  END IF;
END
$mig$;

CREATE INDEX IF NOT EXISTS idx_recruits_origen ON public.recruits(origen);

COMMENT ON COLUMN public.recruits.origen IS
  'apply = candidato que entro por el formulario. equipo = fila sintetica para '
  'colgarle un metodo de pago a un miembro de equipo_empowerlink; NO cuenta '
  'como candidato en get_leaderboard, get_public_metrics ni get_podio_recruits.';

-- ----------------------------------------------------------------------------
-- 3. Que las funciones de candidatos no cuenten las filas de equipo
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_leaderboard()
RETURNS TABLE(recruiter_id uuid, recruiter_name text, recruit_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
BEGIN
  RETURN QUERY
  SELECT r.id, r.full_name, COUNT(rec.id)::bigint
  FROM recruiters r
  -- origen = 'equipo' excluido: son agentes que ya estan en el equipo, no
  -- captaciones. Contarlos inflaria el tablero sin que nadie recruitingue.
  LEFT JOIN recruits rec ON rec.recruiter_id = r.id
                       AND COALESCE(rec.origen, 'apply') <> 'equipo'
  GROUP BY r.id, r.full_name
  ORDER BY recruit_count DESC;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_public_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
DECLARE
  result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'rejected_candidates', (SELECT COUNT(*) FROM recruits WHERE status = 'rejected' AND COALESCE(origen,'apply') <> 'equipo'),
    'inactive_agents',     (SELECT COUNT(*) FROM agents WHERE status = 'inactive'),
    'active_agents',       (SELECT COUNT(*) FROM agents WHERE status = 'active'),
    'at_risk_agents',      (SELECT COUNT(*) FROM agents WHERE status = 'at_risk'),
    'total_recruits',      (SELECT COUNT(*) FROM recruits WHERE COALESCE(origen,'apply') <> 'equipo'),
    'total_spots',         (SELECT total_spots FROM global_settings LIMIT 1),
    'spots_remaining',     (SELECT GREATEST(total_spots - (SELECT COUNT(*) FROM agents WHERE status IN ('active','at_risk')), 0) FROM global_settings LIMIT 1)
  ) INTO result;
  RETURN result;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_podio_recruits()
RETURNS TABLE(id uuid, full_name text, phone_model text, status text, created_at timestamp with time zone, refer_id text, estado text, municipio text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
  SELECT r.id, r.full_name, r.phone_model, r.status, r.created_at, r.refer_id, r.estado, r.municipio
  FROM public.recruits r
  WHERE COALESCE(r.origen, 'apply') <> 'equipo'
$fn$;

-- OJO con search_recruits: devuelve SOLO (id, full_name) y LIMIT 10. Se
-- reprodujo con esa firma exacta a proposito, porque CREATE OR REPLACE no puede
-- cambiar el tipo de retorno de una funcion que ya existe: si el RETURNS TABLE
-- no coincide, Postgres aborta y se cae TODA la migracion, no solo este CREATE.
CREATE OR REPLACE FUNCTION public.search_recruits(p_query text)
RETURNS TABLE(id uuid, full_name text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = 'public'
AS $fn$
  SELECT r.id, r.full_name
  FROM public.recruits r
  WHERE COALESCE(r.origen, 'apply') <> 'equipo'
    AND r.full_name ILIKE '%' || COALESCE(p_query, '') || '%'
  LIMIT 10
$fn$;

-- ----------------------------------------------------------------------------
-- 4. El trigger: cada INSERT en equipo_empowerlink deja la fila de pago lista
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_zz_equipo_pago_ensure()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_recruit_id uuid;
BEGIN
  -- Placeholders de planta: no son personas, no se les crea nada.
  IF public._byp_es_placeholder(NEW.nombre) THEN
    RETURN NEW;
  END IF;

  IF NEW.nombre IS NULL OR btrim(NEW.nombre) = '' THEN
    RETURN NEW;
  END IF;

  v_recruit_id := public._byp_match_nombre(NEW.nombre, NEW.suppervisot_id);

  -- No hay recruit con ese nombre: se crea uno de tipo 'equipo'. La fila es
  -- sintetica y NO tiene whatsapp a proposito: el trigger
  -- sync_formulario_aitrainer_on_recruits borra leads de formulario-aitrainer
  -- por coincidencia de whatsapp, y un miembro del equipo no debe desaparecer
  -- del Pool.
  IF v_recruit_id IS NULL THEN
    INSERT INTO public.recruits (full_name, phone_model, recruiter_id, origen)
    VALUES (btrim(NEW.nombre), 'n/a', NEW.suppervisot_id, 'equipo')
    RETURNING id INTO v_recruit_id;
  END IF;

  -- La fila de pago es lo que da el link. ON CONFLICT DO NOTHING porque
  -- recruit_id es UNIQUE: si el recruit ya tenia su fila, no se toca (se
  -- respeta el binance_id y el candado que ya tenga).
  INSERT INTO public.recruit_payment_methods
    (recruit_id, full_name, method, status, source, recruiter_id)
  VALUES
    (v_recruit_id, btrim(NEW.nombre), 'binance', 'pending', 'equipo', NEW.suppervisot_id)
  ON CONFLICT (recruit_id) DO NOTHING;

  NEW.id := v_recruit_id;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_zz_equipo_pago_ensure ON public.equipo_empowerlink;
CREATE TRIGGER trg_zz_equipo_pago_ensure
  BEFORE INSERT ON public.equipo_empowerlink
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_zz_equipo_pago_ensure();

COMMENT ON FUNCTION public.trg_zz_equipo_pago_ensure() IS
  'Crea la fila de recruit_payment_methods (y el recruit si falta) cada vez que '
  'se inserta un miembro en equipo_empowerlink, y deja NEW.id con el '
  'recruits.id para que el link de pago quede vinculado. El nombre trg_zz_ es lo '
  'que garantiza que corra despues de trg_sync_equipo_empowerlink_suppervisot_id '
  'y antes de validate_equipo_recruit_match_trigger.';

-- ----------------------------------------------------------------------------
-- 5. Backfill de las 165 filas que YA existen
-- ----------------------------------------------------------------------------
-- EL FILTRO DEL UPDATE ES `participante_id`, NO `id`. equipo_empowerlink no
-- tiene clave primaria, y `id` esta en NULL en 125 de 165 filas: filtrar por
-- `WHERE id = r.id` se traducía en `WHERE id = NULL`, que no matchea ni una
-- sola fila, y el backfill terminaba sin escribir nada sin dar ningun error.
-- `participante_id` es UNIQUE en las 165 filas y nunca es NULL, asi que es el
-- unico discriminador estable de esta tabla.
--
-- Se hace fila por fila con excepcion por fila: el trigger
-- validate_equipo_recruit_match RECHAZA el update cuando el recruit pertenece a
-- otro recruiter que el supervisor de la fila, y eso no debe abortar el resto
-- del backfill (pasa en las filas con supervisor "Sin supervisor" o
-- desalineado, que son muchas).
DO $mig$
DECLARE
  r            RECORD;
  v_recruit_id uuid;
  v_creados    integer := 0;
  v_pagos      integer := 0;
  v_ids        integer := 0;
  v_fallidos   integer := 0;
  v_fallidos_log text := '';
BEGIN
  FOR r IN
    SELECT participante_id, id, nombre, suppervisot_id FROM public.equipo_empowerlink
  LOOP
    BEGIN
      CONTINUE WHEN public._byp_es_placeholder(r.nombre);
      CONTINUE WHEN r.nombre IS NULL OR btrim(r.nombre) = '';

      v_recruit_id := public._byp_match_nombre(r.nombre, r.suppervisot_id);

      IF v_recruit_id IS NULL THEN
        INSERT INTO public.recruits (full_name, phone_model, recruiter_id, origen)
        VALUES (btrim(r.nombre), 'n/a', r.suppervisot_id, 'equipo')
        RETURNING id INTO v_recruit_id;
        v_creados := v_creados + 1;
      END IF;

      INSERT INTO public.recruit_payment_methods
        (recruit_id, full_name, method, status, source, recruiter_id)
      VALUES
        (v_recruit_id, btrim(r.nombre), 'binance', 'pending', 'equipo', r.suppervisot_id)
      ON CONFLICT (recruit_id) DO NOTHING;
      IF FOUND THEN v_pagos := v_pagos + 1; END IF;

      IF r.id IS DISTINCT FROM v_recruit_id THEN
        UPDATE public.equipo_empowerlink
           SET id = v_recruit_id
         WHERE participante_id = r.participante_id;
        IF FOUND THEN v_ids := v_ids + 1; END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_fallidos := v_fallidos + 1;
      v_fallidos_log := v_fallidos_log || format('%s -> %s; ', r.nombre, SQLERRM);
    END;
  END LOOP;

  RAISE NOTICE '[pago-equipo] recruits creados=% pagos creados=% ids escritos=% fallidos=%',
    v_creados, v_pagos, v_ids, v_fallidos;
  IF v_fallidos > 0 THEN
    RAISE NOTICE '[pago-equipo] fallidos: %', left(v_fallidos_log, 1500);
  END IF;
END
$mig$;

-- ----------------------------------------------------------------------------
-- 6. Verificacion (no en tiempo de migracion, para leerla con calma)
-- ----------------------------------------------------------------------------
--   -- filas de equipo sin fila de pago:
--   SELECT count(*) FROM public.equipo_empowerlink e
--    WHERE NOT public._byp_es_placeholder(e.nombre)
--      AND NOT EXISTS (SELECT 1 FROM public.recruit_payment_methods pm WHERE pm.recruit_id = e.id);
--
--   -- metrics publicas (no deben moverse):
--   SELECT * FROM public.get_public_metrics();
--   SELECT * FROM public.get_leaderboard();

RESET client_encoding;
RESET search_path;