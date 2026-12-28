-- Mónica López (Mónica Gabriela López Luis) usa tres correos de Minute/Gmail.
-- Se vinculan al mismo podio_agent para que /aitrainer/app y /aitrainer/eod
-- muestren el mismo panel y /aitrainer/podio acredite todo a su ficha.
--
-- mnicalopezluis@gmail.com tenía un alias automático ("aitrainer app") que
-- apuntaba a una ficha fantasma creada por la app (podio_agent "Mnicalopezluis").
-- Se reemplaza por el vínculo explícito y se elimina la ficha fantasma.
-- mnicaluis@gmail.com coincide con "MONICA GABRIELA LOPEZ LUIS" en recruits.
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note)
SELECT lower(v.email), v.agente, 'tipo: Relacionado'
FROM (VALUES
  ('mnicalopezluis+monica@gmail.com', 'Mónica López'),
  ('mnicaluis@gmail.com',             'Mónica López'),
  ('mnicalopezluis@gmail.com',        'Mónica López')
) AS v(email, agente)
WHERE EXISTS (
  SELECT 1 FROM public.equipo_empowerlink e WHERE e.nombre = v.agente
)
ON CONFLICT (minute_email) DO UPDATE
SET podio_agent = EXCLUDED.podio_agent,
    note = EXCLUDED.note;

-- Los snapshots historicos del EoD se guardaron sin agente_nombre. Se
-- completan para que cualquier lectura por nombre los acredite a Mónica López.
UPDATE public.eod_minute_residencial
SET agente_nombre = 'Mónica López'
WHERE lower(btrim(email_minute)) IN (
    'mnicalopezluis+monica@gmail.com',
    'mnicaluis@gmail.com',
    'mnicalopezluis@gmail.com'
  )
  AND (agente_nombre IS NULL OR btrim(agente_nombre) = '');

-- Ficha fantasma creada por /aitrainer/app al iniciar sesión con el alias
-- automático: sin horas, sin pagos y con el mismo id en recruits.
-- Primero equipo_empowerlink: su id es FK a recruits con ON DELETE SET NULL.
DELETE FROM public.equipo_empowerlink e
WHERE e.nombre = 'Mnicalopezluis'
  AND e.fuente = 'aitrainer-app'
  AND e.email = 'mnicalopezluis@gmail.com';

DELETE FROM public.recruits r
WHERE r.id = 'a4891d49-bf10-4581-a478-44d0b33c0df9'
  AND r.full_name = 'Mnicalopezluis';
