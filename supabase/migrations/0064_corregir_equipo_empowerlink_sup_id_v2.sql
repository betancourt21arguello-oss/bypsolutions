-- Corregir equipo_empowerlink corrompido por el scraper unificado
-- Orden IMPORTANTE: corregir supervisor PRIMERO (dispara trigger que pone suppervisot_id=NULL),
-- luego corregir suppervisot_id SIN tocar supervisor (así el trigger no se dispara de nuevo).

-- 1) Corregir supervisor basado en recruits + recruiters
UPDATE public.equipo_empowerlink e
SET supervisor = rec.full_name
FROM public.recruits r
JOIN public.recruiters rec ON rec.id = r.recruiter_id
WHERE e.id = r.id
  AND e.supervisor IS DISTINCT FROM rec.full_name;

-- 2) Corregir suppervisot_id basado en recruits (sin tocar supervisor -> trigger no se dispara)
UPDATE public.equipo_empowerlink e
SET suppervisot_id = r.recruiter_id
FROM public.recruits r
WHERE e.id = r.id
  AND e.suppervisot_id IS DISTINCT FROM r.recruiter_id;

-- 3) Verificar
SELECT count(*) AS total,
       count(suppervisot_id) AS con_sup_id,
       count(*) FILTER (WHERE suppervisot_id IS NULL) AS sin_sup_id
FROM public.equipo_empowerlink;

-- 4) Muestra
SELECT nombre, supervisor, suppervisot_id, estado
FROM public.equipo_empowerlink
ORDER BY nombre
LIMIT 20;
