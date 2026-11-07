-- Tabla para métricas diarias de agentes Tier 1 (TTAI)
CREATE TABLE metricas_diarias_agentes (
    id UUID DEFAULT extensions.uuid_generate_v4() PRIMARY KEY,
    email_agente TEXT NOT NULL,
    fecha_reporte DATE NOT NULL,
    login_hoy BOOLEAN DEFAULT false,
    horas_enviadas_hoy NUMERIC DEFAULT 0,
    horas_enviadas_7_dias NUMERIC DEFAULT 0,
    horas_aprobadas_7_dias NUMERIC DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índice único requerido para upsert con onConflict
CREATE UNIQUE INDEX idx_agente_fecha ON metricas_diarias_agentes (email_agente, fecha_reporte);

-- RLS: acceso solo para service_role
ALTER TABLE metricas_diarias_agentes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access" ON metricas_diarias_agentes
    FOR ALL USING (auth.role() = 'service_role');

-- Comentarios
COMMENT ON TABLE metricas_diarias_agentes IS 'Métricas diarias agregadas de TTAI para agentes Tier 1. Se actualiza por cron horario.';
COMMENT ON COLUMN metricas_diarias_agentes.horas_enviadas_7_dias IS 'Suma de submitted_hours en los últimos 7 días (ventana móvil).';
COMMENT ON COLUMN metricas_diarias_agentes.horas_aprobadas_7_dias IS 'Suma de approved_hours en los últimos 7 días (ventana móvil).';
COMMENT ON COLUMN metricas_diarias_agentes.login_hoy IS 'True si submitted_hours > 0 en fecha_reporte.';