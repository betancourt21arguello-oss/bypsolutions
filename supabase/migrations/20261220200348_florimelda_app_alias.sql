-- Explicitly link the requested Minute/login email to the already-linked active Florimelda identity.
INSERT INTO public.eod_agent_aliases (minute_email,podio_agent,note)
SELECT 'florisanchz+sanchez@gmail.com', a.podio_agent,
       'Vínculo explícito solicitado para aiTrainer App; destino: alias activo existente'
FROM public.eod_agent_aliases a
WHERE lower(btrim(a.minute_email)) = 'florisanchz@gmail.com'
ON CONFLICT (lower(btrim(minute_email))) DO UPDATE SET
  podio_agent = EXCLUDED.podio_agent,
  note = EXCLUDED.note;
