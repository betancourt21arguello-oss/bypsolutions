-- Concede execute de minute_app_sessions_read al rol authenticated
-- para que el frontend (anon -> authenticated tras login) pueda leer
-- sesiones Minute sincronizadas via minute_app_sessions_sync.
GRANT EXECUTE ON FUNCTION public.minute_app_sessions_read(text, text) TO authenticated;
