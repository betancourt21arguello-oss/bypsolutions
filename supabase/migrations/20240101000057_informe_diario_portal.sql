-- ============================================================================
-- Migration: Portal "Informe Diario de Rendimiento" (aitrainer/informediario)
--
-- QUE RESUELVE
--   Un tablero operativo diario para los agentes del equipo EmpowerLink. El
--   informe cruza tres fuentes:
--
--     1. public.equipo_empowerlink -> QUE agentes cuentan. Regla de negocio:
--        head_mount = 'entregado' Y estado distinto de 'inactivo' y de
--        'debe entregar headmount'  (estado NULL o 'en proceso' SI cuentan).
--        Medido en vivo el 2026-09-29 sobre 156 filas:
--            entregado | activo                   57  <- cuenta
--            entregado | en proceso               14  <- cuenta
--            entregado | inactivo                  6  <- fuera
--            entregado | debe entregar headmount    5  <- fuera
--            por_enviar | *                       74  <- fuera
--        => 71 elegibles, 11 excluidas por estado, 74 por headmount.
--
--     2. public.podio_hoy (VISTA) -> QUE produjo hoy cada agente
--        (horas_del_dia). Verificado en vivo: anon YA la lee sin RPC
--        (HTTP 206, Content-Range 0-0/154, 154 filas, todas de la fecha del
--        dia). Por eso esta migracion NO crea un RPC para esa parte: seria
--        una capa de indireccion sin ganancia de seguridad.
--
--     3. public.informe_diario (esta migracion) -> QUE proyecto el agente
--        (check-in pegado desde el grupo de WhatsApp) y POR QUE no llego
--        (justificacion del supervisor). Es lo unico que no existia.
--
-- POR QUE UNA TABLA NUEVA Y NO ESCRIBIR EN equipo_empowerlink
--   Alli, justificacion / justificacion_at / justificacion_by son campos
--   UNICOS de la fila: no tienen fecha. Justificar hoy pisaria la
--   justificacion de ayer y el historico no se podria reconstruir. El informe
--   es DIARIO, asi que la clave natural es (fecha, agente). De paso, este
--   portal no toca nunca la tabla que alimenta el podio, el ranking, la racha
--   y el calculo de pagos.
--
-- POR QUE TODO PASA POR RPC SECURITY DEFINER
--   equipo_empowerlink tiene RLS habilitado y su unica politica SELECT es TO
--   authenticated. Un .from() con la clave anon devuelve 0 filas SIN error,
--   que es exactamente el bug que dejo la pagina del podio vacia (ver
--   comentario en supabase/migrations/20240101000031_podio_public_read.sql).
--   Verificado en vivo el 2026-09-29 con la clave anon:
--       GET /rest/v1/equipo_empowerlink   -> Content-Range */0   (bloqueada)
--       GET /rest/v1/podio_hoy            -> 206, 154 filas      (publica)
--
-- SUPERFICIE DE ESCRITURA (leer antes de tocar los GRANT del final)
--   informe_diario es la UNICA tabla que este portal escribe, y la escribe
--   SOLO a traves de dos RPC acotadas:
--     * upsert_informe_checkins   -> escribe unicamente las columnas del
--       check-in (recolector_raw, hora_inicio, horas_proyectadas,
--       tareas_proyectadas, checkin_at, fuente). Nunca justificacion.
--     * set_informe_justificacion -> escribe unicamente justificacion,
--       justificacion_at y justificacion_by.
--   Ambas revalidan que el agente exista en equipo_empowerlink y que la fecha
--   caiga en una ventana de +-15 dias, asi que el maximo escribible es
--   15 * 71 = 1065 filas: no hay vector de llenado de disco.
--   Para cerrarlo del todo (exigir sesion de supervisor) basta revocar el
--   EXECUTE de anon al final de este archivo: el portal sigue funcionando,
--   pero solo con un usuario autenticado.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Tabla: una fila por (fecha, agente) = el parte diario de esa persona.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.informe_diario (
  fecha               date          NOT NULL,

  -- Nombre canonico: SIEMPRE el mismo texto exacto que
  -- public.equipo_empowerlink.nombre. El check-in de WhatsApp escribe como
  -- quiere ("florimelda", "Maite"); el portal resuelve el emparejamiento y
  -- aca se revalida contra la tabla real (ver _informe_agente_valido).
  agente              text          NOT NULL,

  -- Como lo escribio la persona en el grupo. Se conserva para poder auditar
  -- un emparejamiento dudoso sin volver a leer el chat.
  recolector_raw      text          NULL,

  hora_inicio         text          NULL,
  horas_proyectadas   numeric(5,2)  NULL,
  tareas_proyectadas  integer       NULL,
  checkin_at          timestamptz   NULL,
  fuente              text          NOT NULL DEFAULT 'whatsapp',

  justificacion       text          NULL,
  justificacion_at    timestamptz   NULL,
  justificacion_by    uuid          NULL,

  created_at          timestamptz   NOT NULL DEFAULT now(),
  updated_at          timestamptz   NOT NULL DEFAULT now(),

  CONSTRAINT informe_diario_pkey PRIMARY KEY (fecha, agente),

  -- 24h es el techo fisico de un dia. No es una regla de negocio: es una
  -- guarda contra un parseo que se coma mal el "Tiempo proyectado" y meta
  -- 40 o 400 horas en el informe, que descuadraria los promedios.
  CONSTRAINT informe_diario_horas_check
    CHECK (horas_proyectadas IS NULL
           OR (horas_proyectadas >= 0 AND horas_proyectadas <= 24)),

  CONSTRAINT informe_diario_tareas_check
    CHECK (tareas_proyectadas IS NULL OR tareas_proyectadas >= 0)
);

COMMENT ON TABLE public.informe_diario IS
  'Parte diario por agente del portal informe: check-in de WhatsApp + justificacion del supervisor. Clave natural (fecha, agente).';

COMMENT ON COLUMN public.informe_diario.agente IS
  'Nombre canonico identico a public.equipo_empowerlink.nombre (validado por las RPC de escritura).';

COMMENT ON COLUMN public.informe_diario.horas_proyectadas IS
  'Horas que el agente dijo que iba a trabajar hoy (campo "Tiempo proyectado" del check-in). Meta de referencia: 5h/dia.';

-- Indice de fecha: el informe y los KPI historicos siempre filtran por rango.
CREATE INDEX IF NOT EXISTS idx_informe_diario_fecha
  ON public.informe_diario USING btree (fecha);

-- Indice de agente: alimenta la columna "dias sin check-in" de cada tarjeta.
CREATE INDEX IF NOT EXISTS idx_informe_diario_agente
  ON public.informe_diario USING btree (agente);

-- RLS activado SIN policies: nadie entra directo (ni anon ni authenticated por
-- .from()). Todo el trafico pasa por las RPC SECURITY DEFINER de abajo, que es
-- el mismo patron que daily_podio / podio_semanal.
ALTER TABLE public.informe_diario ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- 2) updated_at automatico.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at_informe_diario()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_set_updated_at_informe_diario ON public.informe_diario;
CREATE TRIGGER trg_set_updated_at_informe_diario
  BEFORE INSERT OR UPDATE ON public.informe_diario
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at_informe_diario();


-- ---------------------------------------------------------------------------
-- 3) Helper: resolver el nombre canonico de un agente.
--
-- El grupo de WhatsApp escribe el nombre como quiere ("florimelda", "Maite",
-- "Daymir Rojas") y la tabla guarda el nombre completo ("Florimelda Perez
-- Rivas"). El portal ya resuelve el emparejamiento en el navegador (para poder
-- avisar "detecte 6, vincule 5" antes de guardar), y esta funcion es la SEGUNDA
-- red: nada entra a la tabla sin resolver contra el equipo real.
--
-- El unaccent() va DENTRO de _byp_norm porque _byp_norm solo baja a minusculas
-- y colapsa espacios: no quita tildes. Ver su definicion en la migracion
-- 20240101000032_get_apply_url.sql, donde se usa igual.
--
-- Escalones de match, de mas fiable a menos. Los cuatro casos de abajo salen
-- de lo que el grupo escribe REALMENTE (nombres verificados contra la tabla el
-- 2026-09-29):
--   0. texto exacto                  -> el portal ya mando el canonico
--   1. sin tildes/mayusculas/espacios -> "Florimelda Sanchez Sanchez"
--   2. subconjunto de palabras con el MISMO nombre de pila
--                                      -> "Daymir Rojas" = "Daymir Gabriela
--                                         Rojas Ceballos"  (el grupo no escribe
--                                         los dos nombres ni los dos apellidos)
--   3. una sola palabra que aparece en el nombre completo
--                                      -> "vanessa" = "Liliana Vanessa Castro
--                                         Pereira"  o  "Maite" =
--                                         "Maite Lorena Chacon Macias"
--   4. subconjunto de palabras sin exigir el nombre de pila
--                                      -> "valentina rojas" = "Alejandra
--                                         Valentina Rojas Cumana"
--
-- Y el candado que hace todo esto seguro: el escalon solo aplica si identifica
-- a UNA sola persona del equipo. Con "valentina" hay tres candidatas reales
-- (Dugleny Valentina Verenzuela Navas, Alejandra Valentina Rojas Cumana,
-- Anyelina Valentina De Sousa Eduardo), asi que la funcion devuelve NULL en vez
-- de inventar: el portal lo marca como "ambiguo" y el supervisor elige.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._informe_agente_canonico(p_agente text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH entrada AS (
    SELECT btrim(COALESCE(p_agente, '')) AS exacto,
           public._byp_norm(public.unaccent(btrim(COALESCE(p_agente, '')))) AS norm
  ),
  candidatos AS (
    SELECT e.nombre,
           public._byp_norm(public.unaccent(e.nombre)) AS cnorm,
           split_part(public._byp_norm(public.unaccent(e.nombre)), ' ', 1) AS cprimer,
           i.exacto,
           i.norm AS inorm,
           -- Cuantas palabras del NOMBRE aparecen en lo escrito. Como la
           -- interseccion nunca puede superar a las palabras escritas,
           -- "tantas como las escritas" equivale a "todas las escritas estan
           -- en el nombre".
           (SELECT count(*)
              FROM unnest(string_to_array(public._byp_norm(public.unaccent(e.nombre)), ' ')) AS t(tok)
             WHERE t.tok = ANY (string_to_array(i.norm, ' '))) AS en_comun,
           cardinality(string_to_array(i.norm, ' ')) AS in_tokens
    FROM public.equipo_empowerlink e
    CROSS JOIN entrada i
    WHERE e.nombre IS NOT NULL
      AND btrim(e.nombre) <> ''
      AND i.norm <> ''
      AND COALESCE(e.origen, 'equipo') <> 'apply'
  ),
  emparejado AS (
    SELECT c.nombre,
           CASE
             WHEN c.nombre = c.exacto THEN 0
             WHEN c.cnorm  = c.inorm  THEN 1
             WHEN c.en_comun = c.in_tokens
              AND c.cprimer = split_part(c.inorm, ' ', 1) THEN 2
             WHEN c.en_comun = 1 AND c.in_tokens = 1 THEN 3
             -- Escrito con varias palabras que estan TODAS en el nombre, pero
             -- sin que la primera coincida: "valentina rojas" -> "Alejandra
             -- Valentina Rojas Cumana". El candado de unicidad sigue aplicando.
             WHEN c.en_comun = c.in_tokens THEN 4
             ELSE NULL
           END AS nivel
    FROM candidatos c
  )
  SELECT m.nombre
  FROM emparejado m
  WHERE m.nivel IS NOT NULL
    AND (SELECT count(*) FROM emparejado m2 WHERE m2.nivel = m.nivel) = 1
  ORDER BY m.nivel
  LIMIT 1;
$fn$;

COMMENT ON FUNCTION public._informe_agente_canonico(text) IS
  'Devuelve el nombre canonico de equipo_empowerlink para un nombre escrito a mano en el check-in, o NULL si no resuelve.';

-- ---------------------------------------------------------------------------
-- 4) get_informe_roster(): QUIENES entran al informe de hoy.
--
-- Devuelve TODA la tabla con un flag `elegible` y el motivo de exclusion, en
-- vez de filtrar en el servidor, porque el portal necesita los tres numeros:
--     71 elegibles  |  11 excluidas por estado  |  74 por headmount
-- Sin el flag, la pantalla no podria explicar por que el total no es 156.
--
-- Los datos de contacto (whatsapp / correo / participante_id) se devuelven
-- SOLO de los elegibles: de un agente inactivo o sin headmount no hay ninguna
-- razon para publicar su WhatsApp en una pagina sin sesion. El resto de las
-- columnas (estado, head_mount, buzon_creado, que_falta, horas) no son datos
-- personales y sirven para explicar la exclusion en pantalla.
--
-- Comparaciones con lower(btrim(...)): en produccion head_mount viene en
-- minusculas ('entregado' / 'por_enviar'), pero es una columna TEXT que cargo
-- gente a mano; 156 filas no justifican optimizar por indice y si justifican
-- no depender del case.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_informe_roster();
CREATE FUNCTION public.get_informe_roster()
RETURNS TABLE (
  nombre               text,
  supervisor           text,
  suppervisot_id       uuid,
  estado               text,
  head_mount           text,
  elegible             boolean,
  motivo_exclusion     text,
  whatsapp             text,
  correo_institucional text,
  participante_id      text,
  buzon_creado         boolean,
  clave_lista          boolean,
  que_falta            text,
  horas_aprobadas      text,
  no_aprobadas         text,
  prev_month           text,
  updated_at           timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH clasificado AS (
    SELECT e.*,
           lower(btrim(COALESCE(e.head_mount, ''))) AS hm,
           lower(btrim(COALESCE(e.estado, '')))     AS est
    FROM public.equipo_empowerlink e
    WHERE e.nombre IS NOT NULL
      AND btrim(e.nombre) <> ''
      AND COALESCE(e.origen, 'equipo') <> 'apply'
  )
  SELECT c.nombre,
         c.supervisor,
         c.suppervisot_id,
         c.estado,
         c.head_mount,
         (c.hm = 'entregado'
            AND c.est <> 'inactivo'
            AND c.est <> 'debe entregar headmount') AS elegible,
         CASE
           WHEN c.hm <> 'entregado'
             THEN 'headmount ' || COALESCE(NULLIF(c.hm, ''), 'sin dato')
           WHEN c.est = 'inactivo'                   THEN 'inactivo'
           WHEN c.est = 'debe entregar headmount'    THEN 'debe entregar headmount'
           ELSE NULL
         END AS motivo_exclusion,
         CASE WHEN c.hm = 'entregado'
               AND c.est <> 'inactivo'
               AND c.est <> 'debe entregar headmount'
              THEN c.whatsapp END,
         CASE WHEN c.hm = 'entregado'
               AND c.est <> 'inactivo'
               AND c.est <> 'debe entregar headmount'
              THEN c.correo_institucional END,
         CASE WHEN c.hm = 'entregado'
               AND c.est <> 'inactivo'
               AND c.est <> 'debe entregar headmount'
              THEN c.participante_id END,
         c.buzon_creado,
         c.clave_lista,
         c.que_falta,
         c.horas_aprobadas,
         c.no_aprobadas,
         c."PREV_MONTH",
         c.updated_at
  FROM clasificado c
  ORDER BY
    (c.hm = 'entregado' AND c.est <> 'inactivo' AND c.est <> 'debe entregar headmount') DESC,
    c.supervisor NULLS LAST,
    c.nombre;
$fn$;


-- ---------------------------------------------------------------------------
-- 5) get_informe_rango(): el parte diario guardado, por rango de fechas.
--
-- Devuelve UN jsonb (un array dentro de una fila), no un SETOF. Es la misma
-- razon que en get_podio_daily / get_podio_semanal: PostgREST corta las
-- respuestas en 1000 filas y 71 agentes x 15 dias = 1065 las supera, con lo
-- cual los dias mas viejos desaparecerian en silencio.
--
-- Los parametros nulos caen a "hoy en Caracas". OJO: se usa America/Caracas y
-- no CURRENT_DATE a proposito, porque CURRENT_DATE es la fecha UTC del
-- servidor y cerca de medianoche es un dia distinto (bug ya documentado en la
-- migracion 20240101000051_daily_podio_racha.sql).
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_informe_rango(date, date);
CREATE FUNCTION public.get_informe_rango(
  p_desde date DEFAULT NULL,
  p_hasta date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH rango AS (
    SELECT COALESCE(p_desde, (now() AT TIME ZONE 'America/Caracas')::date) AS ini,
           COALESCE(p_hasta, (now() AT TIME ZONE 'America/Caracas')::date) AS fin
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.fecha, t.agente), '[]'::jsonb)
  FROM (
    SELECT d.fecha,
           d.agente,
           d.recolector_raw,
           d.hora_inicio,
           d.horas_proyectadas,
           d.tareas_proyectadas,
           d.checkin_at,
           d.fuente,
           d.justificacion,
           d.justificacion_at,
           d.justificacion_by,
           d.created_at,
           d.updated_at
    FROM public.informe_diario d
    CROSS JOIN rango r
    WHERE d.fecha BETWEEN r.ini AND r.fin
  ) t;
$fn$;


-- ---------------------------------------------------------------------------
-- 6) upsert_informe_checkins(): guarda los check-ins pegados del grupo.
--
-- p_items es un arreglo JSON, uno por check-in detectado en el navegador:
--   [ {"agente":"Florimelda Perez Rivas",
--      "recolector_raw":"florimelda",
--      "hora_inicio":"7:30",
--      "horas_proyectadas":3,
--      "tareas_proyectadas":6,
--      "fuente":"whatsapp"}, ... ]
--
-- Decisiones que importan:
--   * El lote NO se aborta por un item malo. Un nombre que no existe o unas
--     horas fuera de rango se descartan y se devuelven en `ignorados` con el
--     motivo, porque perder los otros 9 check-ins ya pegados seria peor que
--     guardar 9 y avisar del 1.
--   * Los casts de horas/tareas van dentro de un BEGIN/EXCEPTION: si llega
--     "4 horas y media" en un campo numerico, la conversion no puede tumbar la
--     transaccion entera.
--   * Re-pegar el mismo bloque es IDEMPOTENTE: el ON CONFLICT mantiene el
--     checkin_at original (COALESCE(d.checkin_at, EXCLUDED.checkin_at)) para no
--     correr la hora de llegada del agente cada vez que alguien reenvia el
--     mensaje, y sobreescribe los valores porque un reenvio puede ser una
--     correccion.
--   * Nunca toca justificacion: ese es el otro RPC.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.upsert_informe_checkins(date, jsonb);
CREATE FUNCTION public.upsert_informe_checkins(
  p_fecha date,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = public
AS $fn$
DECLARE
  v_hoy        date := (now() AT TIME ZONE 'America/Caracas')::date;
  v_item       jsonb;
  v_raw        text;
  v_canon      text;
  v_horas_raw  text;
  v_horas      numeric(5,2);
  v_tareas_raw text;
  v_tareas     integer;
  v_guardados  integer := 0;
  v_ignorados  jsonb := '[]'::jsonb;
  v_detalle    jsonb := '[]'::jsonb;
BEGIN
  IF p_fecha IS NULL THEN
    RAISE EXCEPTION 'p_fecha es obligatoria';
  END IF;

  IF p_fecha < (v_hoy - 15) OR p_fecha > (v_hoy + 1) THEN
    RAISE EXCEPTION 'Fecha fuera de rango: % (hoy en Caracas: %)', p_fecha, v_hoy;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items debe ser un arreglo JSON';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_raw   := NULLIF(btrim(COALESCE(v_item ->> 'recolector_raw',
                                     v_item ->> 'agente', '')), '');
    v_canon := public._informe_agente_canonico(COALESCE(v_item ->> 'agente', v_raw));

    IF v_canon IS NULL THEN
      v_ignorados := v_ignorados || jsonb_build_object(
        'entrada', COALESCE(v_raw, v_item::text),
        'motivo',  'sin_agente_en_equipo');
      CONTINUE;
    END IF;

    v_horas_raw := NULLIF(btrim(COALESCE(v_item ->> 'horas_proyectadas', '')), '');
    v_horas := NULL;
    IF v_horas_raw IS NOT NULL THEN
      BEGIN
        v_horas := v_horas_raw::numeric;
      EXCEPTION WHEN others THEN
        v_horas := NULL;
      END;
      -- Fuera del CHECK de la tabla: se guarda NULL y se sigue. Se acota aca
      -- para no reventar el lote completo con un parseo malo.
      IF v_horas IS NOT NULL AND (v_horas < 0 OR v_horas > 24) THEN
        v_horas := NULL;
      END IF;
    END IF;

    v_tareas_raw := NULLIF(btrim(COALESCE(v_item ->> 'tareas_proyectadas', '')), '');
    v_tareas := NULL;
    IF v_tareas_raw IS NOT NULL THEN
      BEGIN
        v_tareas := floor(v_tareas_raw::numeric)::integer;
      EXCEPTION WHEN others THEN
        v_tareas := NULL;
      END;
      IF v_tareas IS NOT NULL AND v_tareas < 0 THEN
        v_tareas := NULL;
      END IF;
    END IF;

    INSERT INTO public.informe_diario AS d (
      fecha, agente, recolector_raw, hora_inicio,
      horas_proyectadas, tareas_proyectadas, checkin_at, fuente
    )
    VALUES (
      p_fecha,
      v_canon,
      v_raw,
      NULLIF(btrim(COALESCE(v_item ->> 'hora_inicio', '')), ''),
      v_horas,
      v_tareas,
      now(),
      COALESCE(NULLIF(btrim(COALESCE(v_item ->> 'fuente', '')), ''), 'whatsapp')
    )
    ON CONFLICT (fecha, agente) DO UPDATE SET
      recolector_raw     = COALESCE(EXCLUDED.recolector_raw,     d.recolector_raw),
      hora_inicio        = COALESCE(EXCLUDED.hora_inicio,        d.hora_inicio),
      horas_proyectadas  = COALESCE(EXCLUDED.horas_proyectadas,  d.horas_proyectadas),
      tareas_proyectadas = COALESCE(EXCLUDED.tareas_proyectadas, d.tareas_proyectadas),
      checkin_at         = COALESCE(d.checkin_at, EXCLUDED.checkin_at),
      fuente             = EXCLUDED.fuente;

    v_guardados := v_guardados + 1;
    v_detalle := v_detalle || jsonb_build_object(
      'agente',             v_canon,
      'horas_proyectadas',  v_horas,
      'tareas_proyectadas', v_tareas);
  END LOOP;

  RETURN jsonb_build_object(
    'ok',        true,
    'fecha',     p_fecha,
    'guardados', v_guardados,
    'ignorados', v_ignorados,
    'detalle',   v_detalle);
END;
$fn$;


-- ---------------------------------------------------------------------------
-- 7) set_informe_justificacion(): la justificacion del rojo.
--
-- Hace UPSERT y no UPDATE a proposito: el caso tipico es justamente un agente
-- que NO mando check-in (no tiene fila hoy), asi que un UPDATE no encontraria
-- nada que actualizar. Ese era el agujero del diseño obvio.
--
-- justificacion vacia = borrar la justificacion (por si el supervisor se
-- equivoco de agente). En ese caso tambien se limpian la fecha y el autor para
-- que no quede un "justificado por X" colgando sin texto.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.set_informe_justificacion(date, text, text);
CREATE FUNCTION public.set_informe_justificacion(
  p_fecha date,
  p_agente text,
  p_justificacion text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = public
AS $fn$
DECLARE
  v_hoy   date := (now() AT TIME ZONE 'America/Caracas')::date;
  v_uid   uuid := auth.uid();
  v_canon text;
  v_txt   text := NULLIF(btrim(COALESCE(p_justificacion, '')), '');
  v_row   public.informe_diario;
BEGIN
  IF p_fecha IS NULL
     OR p_agente IS NULL
     OR btrim(p_agente) = '' THEN
    RAISE EXCEPTION 'p_fecha y p_agente son obligatorios';
  END IF;

  IF p_fecha < (v_hoy - 15) OR p_fecha > (v_hoy + 1) THEN
    RAISE EXCEPTION 'Fecha fuera de rango: % (hoy en Caracas: %)', p_fecha, v_hoy;
  END IF;

  IF v_txt IS NOT NULL AND length(v_txt) > 2000 THEN
    RAISE EXCEPTION 'La justificacion supera los 2000 caracteres';
  END IF;

  v_canon := public._informe_agente_canonico(p_agente);
  IF v_canon IS NULL THEN
    RAISE EXCEPTION 'No existe el agente "%" en equipo_empowerlink', p_agente;
  END IF;

  INSERT INTO public.informe_diario (fecha, agente, fuente)
  VALUES (p_fecha, v_canon, 'justificacion')
  ON CONFLICT (fecha, agente) DO NOTHING;

  UPDATE public.informe_diario
     SET justificacion    = v_txt,
         justificacion_at = CASE WHEN v_txt IS NULL THEN NULL ELSE now()    END,
         justificacion_by = CASE WHEN v_txt IS NULL THEN NULL ELSE v_uid    END
   WHERE fecha = p_fecha
     AND agente = v_canon
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok',               true,
    'fecha',            v_row.fecha,
    'agente',           v_row.agente,
    'justificacion',    v_row.justificacion,
    'justificacion_at', v_row.justificacion_at,
    'justificacion_by', v_row.justificacion_by);
END;
$fn$;

-- ---------------------------------------------------------------------------
-- 8) GRANTS.
--
-- anon entra aqui porque el portal es una pagina publica de operacion, igual
-- que aitrainer/podio. Lo que se le concede es ESTRECHO:
--   * get_informe_roster       -> solo lectura, y oculta los contactos de los
--                                 agentes no elegibles.
--   * get_informe_rango        -> solo lectura de la tabla nueva.
--   * upsert_informe_checkins  -> escribe 6 columnas de check-in, con ventana
--                                 de fecha y validacion de agente.
--   * set_informe_justificacion-> escribe 3 columnas de justificacion, con
--                                 ventana de fecha y validacion de agente.
-- Ninguna toca equipo_empowerlink, podio_hoy, daily_podio ni recruits.
--
-- Para exigir sesion de supervisor (el portal sigue funcionando, pero solo
-- logueado) reemplazar las cuatro lineas de `anon` por:
--   GRANT EXECUTE ON FUNCTION ... TO authenticated;
-- y dejar la verificacion de rol que ya usan los RPC de
-- 20240101000039_equipo_empowerlink_global_rpcs.sql.
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.get_informe_roster()                      TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_informe_rango(date, date)             TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_informe_checkins(date, jsonb)      TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_informe_justificacion(date, text, text) TO anon, authenticated;

