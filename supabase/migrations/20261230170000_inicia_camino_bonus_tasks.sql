-- Fase 2 (inicia) — BORRADOR, NO APLICADO.
-- Agrega el camino de carrera a leads y bonus de STRIKER.
-- Revisar en preview antes de aplicar en produccion.

-- 1) Camino por lead. 'legacy' = flujo actual (agentes existentes hasta asignacion manual).
ALTER TABLE public."formulario-aitrainer"
  ADD COLUMN IF NOT EXISTS camino text;

ALTER TABLE public."formulario-aitrainer"
  DROP CONSTRAINT IF EXISTS formulario_aitrainer_camino_check;
ALTER TABLE public."formulario-aitrainer"
  ADD CONSTRAINT formulario_aitrainer_camino_check
  CHECK (camino IS NULL OR camino IN ('vanguardia','overclock','striker','legacy'));

CREATE INDEX IF NOT EXISTS idx_formulario_aitrainer_camino
  ON public."formulario-aitrainer" (camino);

-- 2) Tareas de bonus de STRIKER (horas bonus / Boveda). Solo service_role escribe.
CREATE TABLE IF NOT EXISTS public.inicia_bonus_tasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id      uuid REFERENCES public."formulario-aitrainer"(id) ON DELETE CASCADE,
  categoria    text NOT NULL,
  titulo       text NOT NULL,
  estado       text NOT NULL DEFAULT 'en_validacion'
               CHECK (estado IN ('en_validacion','disponible','extraida','rechazada')),
  horas_bonus  numeric(6,2) NOT NULL DEFAULT 0 CHECK (horas_bonus >= 0),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inicia_bonus_tasks_lead ON public.inicia_bonus_tasks (lead_id);

ALTER TABLE public.inicia_bonus_tasks ENABLE ROW LEVEL SECURITY;
-- Sin politicas para anon/authenticated: solo service_role (Edge Functions) accede.
