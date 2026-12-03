-- Tabla exclusiva del programa Patrocina (aitrainer/patrocina)
-- Registra cada reserva de equipo (iPhone 12 en comodato) realizada desde la landing.
CREATE TABLE IF NOT EXISTS patrocina_reservas (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  ref TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  units INTEGER NOT NULL,
  total NUMERIC NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pendiente',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE patrocina_reservas ENABLE ROW LEVEL SECURITY;

-- Inserciones anonimas permitidas (landing sin sesion)
CREATE POLICY "Allow anonymous inserts into patrocina_reservas"
ON patrocina_reservas FOR INSERT TO anon WITH CHECK (true);

-- Lecturas anonimas permitidas
CREATE POLICY "Allow anonymous reads from patrocina_reservas"
ON patrocina_reservas FOR SELECT TO anon USING (true);

CREATE INDEX IF NOT EXISTS idx_patrocina_reservas_ref ON patrocina_reservas(ref);
CREATE INDEX IF NOT EXISTS idx_patrocina_reservas_email ON patrocina_reservas(email);
CREATE INDEX IF NOT EXISTS idx_patrocina_reservas_created_at ON patrocina_reservas(created_at DESC);
