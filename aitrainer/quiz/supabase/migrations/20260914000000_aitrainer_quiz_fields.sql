-- =====================================================================
--  Migración · Quiz "Entrena la IA" (Minute Data) → public."formulario-aitrainer"
--  Pegar completo en Supabase → SQL Editor → Run.  Es idempotente (IF NOT EXISTS).
--
--  La tabla original ya tiene:
--    nombre, whatsapp, dispositivo, disponibilidad_100h,
--    confirmo_venezuela, confirmo_fibra, confirmo_calidad, confirmo_sin_caras,
--    confirmo_headmount, fit_score, created_at, id, claimed_by, claimed_at,
--    disqualified, disqualified_at, disqualified_by, disqualified_by_email,
--    disqualification_reason
--
--  Esta migración agrega lo que el quiz captura y que aún no existía.
-- =====================================================================

alter table public."formulario-aitrainer"
  -- Contacto
  add column if not exists email                     text,
  add column if not exists id_number                 text,

  -- Logística del headmount
  --   'zoom'       → envío a oficina Zoom, cobro en destino (se reembolsa en 1ª mensualidad)
  --   'presencial' → retiro en Caracas o Maracay
  --   'gratis'     → sin capacidad de pagar envío; pide envío sin costo
  add column if not exists entrega_headmount         text,

  -- Jornada diseñada en la calculadora
  add column if not exists horas_dia                 numeric(4,1),
  add column if not exists dias_semana               text,            -- "Lun, Mar, Mié, Jue, Vie, Sáb"
  add column if not exists dias_por_semana           integer,
  add column if not exists horas_mes                 integer,         -- horas_dia × dias_por_semana × 4.33
  add column if not exists tarifa_hora               numeric(4,2),    -- 2.00 | 2.50 | 2.80
  add column if not exists salario_estimado          numeric(8,2),    -- USDT/mes proyectado
  add column if not exists duracion_clip_min         integer,         -- 25 por defecto

  -- Actividades marcadas y plan semanal generado
  add column if not exists actividades               jsonb,           -- [{"id":8,"nombre":"Cambiar Sábanas..."}]
  add column if not exists plan_semanal              jsonb,           -- WeekPlan completo (días, slots, horarios)

  -- Compromiso explícito con las horas calculadas (paso "Tu meta personal")
  add column if not exists confirmo_compromiso_horas boolean,

  -- Copia cruda de todas las respuestas del quiz (a prueba de futuro)
  add column if not exists respuestas_quiz           jsonb,

  -- Trazabilidad del canal de captación
  add column if not exists origen                    text default 'quiz-aitrainer';

-- ---------------------------------------------------------------------
--  Índices útiles para el panel de reclutamiento
-- ---------------------------------------------------------------------
create index if not exists idx_formulario_aitrainer_email
  on public."formulario-aitrainer" using btree (email);

create index if not exists idx_formulario_aitrainer_id_number
  on public."formulario-aitrainer" using btree (id_number);

create index if not exists idx_formulario_aitrainer_created_at
  on public."formulario-aitrainer" using btree (created_at desc);

create index if not exists idx_formulario_aitrainer_fit_score
  on public."formulario-aitrainer" using btree (fit_score desc);

create index if not exists idx_formulario_aitrainer_origen
  on public."formulario-aitrainer" using btree (origen);

create index if not exists idx_formulario_aitrainer_horas_mes
  on public."formulario-aitrainer" using btree (horas_mes desc);

-- ---------------------------------------------------------------------
--  Documentación de columnas (visible en el Table Editor)
-- ---------------------------------------------------------------------
comment on column public."formulario-aitrainer".email                     is 'Correo electrónico del candidato (quiz).';
comment on column public."formulario-aitrainer".id_number                 is 'Cédula de identidad del propietario (V|E + 6-7 dígitos).';
comment on column public."formulario-aitrainer".entrega_headmount         is 'zoom | presencial | gratis — preferencia de entrega del headmount.';
comment on column public."formulario-aitrainer".horas_dia                 is 'Horas de grabación diarias declaradas en la calculadora.';
comment on column public."formulario-aitrainer".dias_semana               is 'Días seleccionados, legible: "Lun, Mar, Mié, Jue, Vie, Sáb".';
comment on column public."formulario-aitrainer".dias_por_semana           is 'Cantidad de días de trabajo por semana.';
comment on column public."formulario-aitrainer".horas_mes                 is 'Proyección mensual = horas_dia × dias_por_semana × 4.33.';
comment on column public."formulario-aitrainer".tarifa_hora               is 'Tarifa USD/h aplicada: 2.00 (≤100h), 2.50 (101–159h), 2.80 (≥160h).';
comment on column public."formulario-aitrainer".salario_estimado          is 'USDT/mes proyectado = horas_mes × tarifa_hora.';
comment on column public."formulario-aitrainer".duracion_clip_min         is 'Duración estándar del clip usada para armar el plan (25 min).';
comment on column public."formulario-aitrainer".actividades               is 'Actividades de la app Minute Data que el candidato puede hacer (id + nombre).';
comment on column public."formulario-aitrainer".plan_semanal              is 'Plan semanal generado por el quiz (días, bloques, slots con horario).';
comment on column public."formulario-aitrainer".confirmo_compromiso_horas is 'Confirmó capacidad/intención/compromiso con las horas calculadas.';
comment on column public."formulario-aitrainer".respuestas_quiz           is 'Snapshot crudo de todas las respuestas del quiz.';
comment on column public."formulario-aitrainer".origen                    is 'Canal de captación. El quiz escribe "quiz-aitrainer".';

-- ---------------------------------------------------------------------
--  INSERT desde el navegador con la anon key.
--  El quiz se despliega como export estático (Cloudflare Pages), así que
--  el navegador escribe DIRECTAMENTE a Supabase con la clave ANON y esta
--  policy permite el INSERT (solo si origen = 'quiz-aitrainer').
--  Quitar si prefieres el flujo service_role (requiere un servidor/datos).
-- ---------------------------------------------------------------------
alter table public."formulario-aitrainer" enable row level security;

drop policy if exists "quiz_aitrainer_insert_anon" on public."formulario-aitrainer";
create policy "quiz_aitrainer_insert_anon"
  on public."formulario-aitrainer"
  for insert
  to anon
  with check (origen = 'quiz-aitrainer');

-- ---------------------------------------------------------------------
--  Verificación rápida (opcional): lista las columnas de la tabla
-- ---------------------------------------------------------------------
-- select column_name, data_type, column_default
--   from information_schema.columns
--  where table_schema = 'public' and table_name = 'formulario-aitrainer'
--  order by ordinal_position;
