-- andreareverol1985+belen@gmail.com es otra cuenta de Minute de la misma persona
-- que andreareverol1985@gmail.com. Toma su mismo podio_agent para que
-- /aitrainer/app y /aitrainer/eod muestren el mismo panel con cualquiera.
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note)
SELECT 'andreareverol1985+belen@gmail.com', a.podio_agent, 'tipo: Relacionado'
FROM public.eod_agent_aliases a
WHERE a.minute_email = 'andreareverol1985@gmail.com'
ON CONFLICT (minute_email) DO UPDATE
SET podio_agent = EXCLUDED.podio_agent,
    note = EXCLUDED.note;
