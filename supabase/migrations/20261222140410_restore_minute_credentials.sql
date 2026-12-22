-- Restaura public.minute_credentials (definida en 20261103000004), que faltaba en produccion.
-- Las filas se recuperan por correo desde minute_credenciales y minute_qa_accounts. Sin claves en el SQL.
CREATE TABLE IF NOT EXISTS public.minute_credentials (
  equipo_tier2_id uuid PRIMARY KEY
    REFERENCES public.equipo_tier2(id) ON DELETE CASCADE,
  email text NOT NULL,
  password text NOT NULL,
  created_at timestamptz,
  error text
);

ALTER TABLE public.minute_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.minute_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.minute_credentials TO service_role;

WITH aprobados AS (
  SELECT t.id,
         lower(btrim(coalesce(nullif(btrim(t.email), ''), p.email))) AS email,
         p.aprobado_at
    FROM public.equipo_tier2 t
    LEFT JOIN public.pendiente_aprobar_tier2 p ON p.equipo_tier2_id = t.id
   WHERE t.aprobacion_status = 'aprobado' OR p.estado = 'aprobado'
)
INSERT INTO public.minute_credentials (equipo_tier2_id, email, password, created_at)
SELECT a.id, a.email, c.password, coalesce(a.aprobado_at, c.created_at, now())
  FROM aprobados a
 CROSS JOIN LATERAL (
   SELECT s.password, s.created_at
     FROM (
       SELECT m.clave_minute AS password, m.created_at, 1 AS prioridad
         FROM public.minute_credenciales m
        WHERE lower(btrim(m.email_minute)) = a.email
       UNION ALL
       SELECT q.password, q.created_at, 2
         FROM public.minute_qa_accounts q
        WHERE lower(btrim(q.email)) = a.email
     ) s
    WHERE nullif(btrim(s.password), '') IS NOT NULL
    ORDER BY s.prioridad, s.created_at DESC NULLS LAST
    LIMIT 1
 ) c
ON CONFLICT (equipo_tier2_id) DO NOTHING;
