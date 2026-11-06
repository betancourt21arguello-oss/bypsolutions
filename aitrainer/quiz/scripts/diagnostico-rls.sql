-- ============================================================================
--  DIAGNÓSTICO Y CORRECCIÓN · RLS para public."formulario-aitrainer"
--  Ejecutar en Supabase → SQL Editor → Run (proyecto gqairkxdsezjodrlvsue)
-- ============================================================================

-- PASO 1: Verificar políticas existentes
SELECT '=== 1. POLÍTICAS ACTUALES ===' AS paso;
SELECT 
    policyname,
    permissive,
    command,
    target,
    roles,
    clause
FROM pg_policies
WHERE schemaname = 'public' 
  AND tablename = 'formulario-aitrainer'
ORDER BY policyname;

-- PASO 2: Verificar columnas críticas
SELECT '=== 2. COLUMNAS RELEVANTES ===' AS paso;
SELECT 
    column_name,
    data_type,
    column_default,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' 
  AND table_name = 'formulario-aitrainer'
  AND column_name IN ('origen', 'nombre', 'whatsapp', 'fit_score', 'email')
ORDER BY ordinal_position;

-- PASO 3: Verificar si RLS está habilitado
SELECT '=== 3. RLS HABILITADO ===' AS paso;
SELECT 
    relname AS tabla,
    relrowsecurity AS rls_habilitado,
    relforcerowsecurity AS force_rls
FROM pg_class
WHERE relname = 'formulario-aitrainer';

-- PASO 4: Corrección - Crear política de INSERT para el quiz (Si no existe)
DO $$
DECLARE
    policy_exists boolean;
BEGIN
    -- Verificar si la política ya existe
    SELECT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE policyname = 'quiz_aitrainer_insert_anon'
        AND tablename = 'formulario-aitrainer'
    ) INTO policy_exists;
    
    IF NOT policy_exists THEN
        RAISE NOTICE '⚠️  La política no existe. Creando...';
        
        -- Asegurar que RLS esté habilitado
        ALTER TABLE public."formulario-aitrainer" ENABLE ROW LEVEL SECURITY;
        
        -- Crear política de INSERT para anon
        EXECUTE $$
            CREATE POLICY "quiz_aitrainer_insert_anon"
                ON public."formulario-aitrainer"
                FOR INSERT
                TO anon
                WITH CHECK (origen = 'quiz-aitrainer')
            $$;
        
        RAISE NOTICE '✅  Política creada exitosamente.';
    ELSE
        RAISE NOTICE '✅  La política quiz_aitrainer_insert_anon ya existe.';
    END IF;
END $$;

-- PASO 5: Asegurar que la columna origen existe
DO $$
DECLARE
    col_exists boolean;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'formulario-aitrainer'
          AND column_name = 'origen'
    ) INTO col_exists;
    
    IF NOT col_exists THEN
        RAISE NOTICE '⚠️  La columna origen no existe. Creándola...';
        ALTER TABLE public."formulario-aitrainer"
            ADD COLUMN origen text DEFAULT 'quiz-aitrainer';
        RAISE NOTICE '✅  Columna origen creada.';
    ELSE
        RAISE NOTICE '✅  La columna origen ya existe.';
    END IF;
END $$;

-- PASO 6: Actualizar filas existentes con origen NULL o vacío
UPDATE public."formulario-aitrainer"
SET origen = 'quiz-aitrainer'
WHERE origen IS NULL OR origen = '';
        
-- PASO 7: Verificar el estado final
SELECT '=== 7. POLÍTICAS DESPUÉS ===' AS paso;
SELECT policyname, command, target, roles, clause
FROM pg_policies
WHERE schemaname = 'public' 
  AND tablename = 'formulario-aitrainer'
ORDER BY policyname;

SELECT '=== 8. FILAS VALIDADAS ===' AS paso;
SELECT COUNT(*) AS total_filas_validas FROM public."formulario-aitrainer"
WHERE origen = 'quiz-aitrainer';

SELECT '=== 9. ÚLTIMOS LEADS ===' AS paso;
SELECT id, nombre, whatsapp, origen, fit_score, created_at
FROM public."formulario-aitrainer"
ORDER BY created_at DESC NULLS LAST
LIMIT 5;
