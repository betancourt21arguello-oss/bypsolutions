-- Vincula todos los correos conocidos de una misma persona en
-- eod_agent_aliases (minute_email -> podio_agent). Dos correos con el mismo
-- podio_agent son la misma persona para /aitrainer/eod y /aitrainer/app.
--
-- Solo vinculos con evidencia explicita:
--   * cuentas "+" cuya cuenta principal ya identifica a la persona,
--   * listas confirmadas de Podio (rosterAliases.js) y podio_roster_links,
--   * ttai_collector_alias y registros con el mismo nombre completo.
-- No toca un correo que ya este vinculado (ON CONFLICT DO NOTHING).
-- Las claves de Minute viven en minute_credenciales y nunca van en el repo.
INSERT INTO public.eod_agent_aliases (minute_email, podio_agent, note)
SELECT v.email, v.agente, 'tipo: Relacionado'
FROM (VALUES
  -- Solicitadas
  ('amariliscarovalera@gmail.com',          'Amarilis Carolina Valera Valera Perez'),
  ('amariliscarovalera+valera@gmail.com',   'Amarilis Carolina Valera Valera Perez'),
  ('pinogrimandennych@gmail.com',           'Dennych Jose Pino Griman'),
  ('pinogrimandennych+dennych@gmail.com',   'Dennych Jose Pino Griman'),
  -- Cuentas "+" con una de las dos mitades sin vincular
  ('montillayannelys57+yamali@gmail.com',   'Yannelys Yamali Montilla'),
  ('oliverrojas1395+javier@gmail.com',      'Oliver Javier Rojas Pérez'),
  ('yalimarhernandez12002+2026@gmail.com',  'Yalimar Hernandez'),
  ('diosamary761@gmail.com',                'Diosmary Leorianny Saraiva Torres'),
  ('sofiblaza@gmail.com',                   'Sofia Ninoska Blanco Zamora'),
  -- Confirmadas en Podio (rosterAliases.js / podio_roster_links)
  ('oscarconfut@hotmail.com',               'Oscar David Flores Henriquez'),
  ('nicole.aroba.2008@gmail.com',           'Nicole Rodríguez'),
  ('francisleor@gmail.com',                 'Francis Esther Leo Rodríguez'),
  ('francisleor@hotmail.com',               'Francis Esther Leo Rodríguez'),
  ('stefanycontrerasal@gmail.com',          'Francis Esther Leo Rodríguez'),
  ('alanysalvarez2106@gmail.com',           'Tayron Gabriel Alvarez Mata'),
  ('jsrodriguez33@gmail.com',               'Yivis Rodríguez'),
  ('ydrv1905@gmail.com',                    'Yivis Rodríguez'),
  ('jjruizperezd05@gmail.com',              'Jonathan Jose Ruiz Perez'),
  ('pgandresaristi24@gmail.com',            'Jonathan Jose Ruiz Perez'),
  ('flormelda311267@gmail.com',             'Florimelda Sánchez Sanchez'),
  ('serviciosprofesionalesv.a.ca@gmail.com','Maria Del Valle Villegas De Torin'),
  ('maitelch4@gmail.com',                   'Maite Lorena Chacon Macias'),
  -- Mismo nombre completo en postulacion / Tier 2 / TTAI
  ('andreshutchings95@gmail.com',           'Andres Eduardo Hutchings Hernandez'),
  ('andreshutchingsh@gmail.com',            'Andres Eduardo Hutchings Hernandez'),
  ('andreareverol20@hotmail.com',           'Andrea Belen Reverol Cortez'),
  ('cinisabel20@gmail.com',                 'Cinthia Isabel Alfonso Morales'),
  ('ronnybravo2004@gmail.com',              'Ronny Jose Bravo Ramos'),
  ('anastasiadelarosa2711@gmail.com',       'Anastasia De La Rosa')
) AS v(email, agente)
-- El nombre debe existir tal cual en el roster: evita crear personas fantasma.
WHERE EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.nombre = v.agente)
ON CONFLICT DO NOTHING;
