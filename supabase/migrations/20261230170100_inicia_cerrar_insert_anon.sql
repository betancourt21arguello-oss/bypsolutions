-- Fase 2 (inicia) — BORRADOR, NO APLICAR.
-- Solo aplicar DESPUES de desplegar y validar la Edge Function `inicia-lead`
-- en preview. Hasta entonces el formulario depende de esta politica.
DROP POLICY IF EXISTS quiz_aitrainer_insert_public ON public."formulario-aitrainer";
