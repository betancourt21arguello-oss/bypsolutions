-- MARIA DEL VALLE VILLEGAS RAMIREZ debe aparecer como "activo" en el tracker.
UPDATE equipo_empowerlink
SET estado = 'activo'
WHERE LOWER(nombre) LIKE '%maria%'
  AND LOWER(nombre) LIKE '%valle%'
  AND LOWER(nombre) LIKE '%villegas%'
  AND LOWER(nombre) LIKE '%ramirez%'
  AND (estado IS NULL OR estado <> 'activo');
