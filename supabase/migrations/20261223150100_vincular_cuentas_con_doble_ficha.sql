-- APLICAR SOLO DESPUES de publicar en Cloudflare Pages el codigo que fusiona
-- las fichas Tier 1 + Tier 2 en calcularPagoPodio (podioPayout.js).
--
-- Estas personas tienen dos fichas en get_podio_equipo (Tier 1 y Tier 2). Con
-- el codigo anterior, vincular el correo Tier 2 deja el pago de /aitrainer/app
-- como "ambiguous" y el panel lo muestra como no disponible.
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note)
SELECT v.email, v.agente, 'tipo: Relacionado'
FROM (VALUES
  ('dmdl597@gmail.com',             'Luis Diaz'),
  ('quemollejachico@gmail.com',     'Jossue Gregoua Molina Contreras'),
  ('jossuegregoua@gmail.com',       'Jossue Gregoua Molina Contreras'),
  ('brandy.yuleixy14@gmail.com',    'Brandy Yuleixy Cudris Álvarez'),
  ('diosmarytorres123@gmail.com',   'Diosmary Leorianny Saraiva Torres'),
  ('lonthemaryplaza@proton.me',     'Lonthemary Valentina Plaza Pierluissi'),
  ('richardandrade.voz@gmail.com',  'Richard Rafael Andrade Pinto')
) AS v(email, agente)
WHERE EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.nombre = v.agente)
ON CONFLICT DO NOTHING;
