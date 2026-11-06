-- =============================================================================
--  DIAGNÓSTICO + FIX · RLS para public."formulario-aitrainer"
--  Proyecto: gqairkxdsezjodrlvsue.supabase.co
--  Ejecutar en: Supabase → SQL Editor → Run
-- =============================================================================
--  Este script:
--    1. Verifica que la tabla existe
--    2. Muestra las políticas de RLS activas
--    3. Crea/repare la policy de INSERT para el rol anon
--    4. Verifica que la columna origen existe y tiene el default correcto
-- =============================================================================

-- ---- 1. Verificar tabla ----------------------------------------------------
\echo '=== 1. Tabla existe? ==='
select table_schema, table_name
  from information_schema.tables
 where table_schema = 'public'
   and table_name = 'formulario-aitrainer';

-- ---- 2. Mostrar políticas de RLS activas -----------------------------------
\echo '=== 2. Políticas de RLS para formulario-aitrainer ==='
select
  pol.policy_name,
  pol.policy_type,
  pol.permissive_type,
  pg_get_expr(pol.qual, pol.polrelid, true) as qual_expression,
  pg_get_expr(pol.with_check, pol.polrelid, true) as with_check_expression
  from pg_policies pol
 where pol.schemaname = 'public'
   and pol.tablename = 'formulario-aitrainer'
 order by pol.policy_name;

-- ---- 3. Verificar que RLS está habilitado -----------------------------------
\echo '=== 3. RLS habilitado? ==='
select relname, relrowsecurity
  from pg_class
 where relname = 'formulario-aitrainer';

-- ---- 4. CREAR/REPARAR políticas de RLS --------------------------------------
\echo '=== 4. Creando/reparando policies de RLS ==='

-- Habilitar RLS si no lo está
alter table public."formulario-aitrainer" enable row level security;

-- Borrar políticas existentes para empezar limpio
drop policy if exists "quiz_aitrainer_insert_anon" on public."formulario-aitrainer";
drop policy if exists "quiz_aitrainer_select_anon" on public."formulario-aitrainer";
drop policy if exists "quiz_aitrainer_update_anon" on public."formulario-aitrainer";

-- INSERT: permite al rol anon insertar siempre que origen = 'quiz-aitrainer'
create policy "quiz_aitrainer_insert_anon"
  on public."formulario-aitrainer"
  for insert
  to anon
  with check (origen = 'quiz-aitrainer' or origen is null);

-- SELECT: permite al rol anon leer los leads (para el panel de admin)
create policy "quiz_aitrainer_select_anon"
  on public."formulario-aitrainer"
  for select
  to anon
  using (true);

-- UPDATE: permite actualizaciones futuras (p.ej. claimed_by)
create policy "quiz_aitrainer_update_anon"
  on public."formulario-aitrainer"
  for update
  to anon
  using (true)
  with check (true);

\echo 'Policies creadas/reparadas.'

-- ---- 5. Verificar/crear columna origen --------------------------------------
\echo '=== 5. Verificar columna origen ==='
do $$
begin
  if not exists (
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'formulario-aitrainer'
       and column_name = 'origen'
  ) then
    alter table public."formulario-aitrainer"
      add column origen text default 'quiz-aitrainer';
    \echo 'Columna origen creada con default ''quiz-aitrainer''.'
  else
    alter table public."formulario-aitrainer"
      alter column origen set default 'quiz-aitrainer';
    \echo 'Columna origen ya existe. Default verificado.'
  end if;
end $$;

-- ---- 6. Verificar que las columnas que el quiz envía existen -----------------
\echo '=== 6. Columnas que el quiz envía (deben existir todas) ==='
select column_name
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'formulario-aitrainer'
   and column_name in (
    'nombre','whatsapp','email','id_number','dispositivo',
    'confirmo_venezuela','confirmo_fibra','confirmo_calidad',
    'confirmo_sin_caras','confirmo_headmount','confirmo_compromiso_horas',
    'fit_score','entrega_headmount','horas_dia','dias_semana',
    'dias_por_semana','horas_mes','tarifa_hora','salario_estimado',
    'duracion_clip_min','actividades','plan_semanal','respuestas_quiz',
    'origen'
  )
 order by ordinal_position;

-- =============================================================================
--  RESUMEN: después de ejecutar esto, el quiz debería poder insertar leads
--  desde el navegador usando la anon key.
-- =============================================================================
