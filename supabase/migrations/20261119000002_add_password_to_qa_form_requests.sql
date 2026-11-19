-- ============================================================================
-- Migration: añadir columna password a minute_qa_form_requests
--
-- Contexto:
--   Se requiere guardar la contrasena de Minute ingresada en el formulario
--   del portal /qa-form/ para que el administrador pueda revisarla si es
--   necesario.
--
-- Seguridad:
--   La columna `password` es SENSIBLE: contiene credenciales de Minute.
--   La tabla solo es accesible con la service_role key (la Pages Function).
--   Nunca se expone al navegador ni a clientes autenticados como anon/authenticated.
-- ============================================================================

ALTER TABLE public.minute_qa_form_requests
  ADD COLUMN IF NOT EXISTS password TEXT;

COMMENT ON COLUMN public.minute_qa_form_requests.password IS
  'Contrasena de Minute ingresada en el portal /qa-form/. SENSIBLE: solo accesible con service_role.';
