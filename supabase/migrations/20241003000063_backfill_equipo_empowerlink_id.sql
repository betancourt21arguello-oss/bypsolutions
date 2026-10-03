-- ============================================================================
-- Migration: backfill equipo_empowerlink.id desde recruit_payment_methods.recruit_id
--
-- Que hace:
--   Rellena la columna id de public.equipo_empowerlink con el
--   ecruit_id (= public.recruits.id) de la entrada correspondiente en
--   public.recruit_payment_methods, haciendo el cruce por nombre.
--
--   id ya existia en produccion (creada a mano en el Dashboard, nunca
--   versionada) y venia en NULL en 148 de 165 filas. En las filas que ya
--   lo tenian, su valor era SIEMPRE igual a un ecruits.id presente en
--   ecruit_payment_methods para el mismo nombre -- por eso esta columna
--   es el destino correcto y no hace falta crear una columna nueva.
--
--   Es aditivo: id no es PK (la tabla no tiene ninguna), ninguna FK lo
--   referencia, y los ~13 RPCs del repo resuelven filas por 
ombre, no
--   por id. Ver el analisis del repo: cero referencias a
--   equipo_empowerlink.id en migraciones, RPCs, TS o edge functions.
--
-- Como se eligio el candidato:
--   1. Cruce por nombre normalizado (minusculas, sin acentos, sin signos,
--      espacios colapsados).
--   2. Descartar candidatos cuyo ecruits.recruiter_id no coincida con
--      equipo_empowerlink.suppervisot_id -- lo exige el trigger
--      alidate_equipo_recruit_match_trigger, que aborta el UPDATE con
--      'El recruit seleccionado no pertenece al recruiter_id/suppervisot_id
--      de esta fila'.
--   3. Con varios candidatos sobrevivientes, preferir el nombre identico
--      (trim + case-sensitive) al de la fila; luego
--      empowerlink_registration_status = 'created'; luego el
--      updated_at mas antiguo.
--   La regla (3) se valido contra las 4 filas que ya traian id correcto
--   y multiple candidato: 4/4 aciertos.
--
-- Que NO cubre:
--   De 199 entradas en recruit_payment_methods, 54 hacian match por nombre
--   contra 46 filas distintas de equipo_empowerlink. 15 ya tenian id
--   correcto. 31 se escribieron... salvo 8 que el trigger bloquea por
--   inconsistencia de datos preexistente (ver el informe del sitio).
--
--   Estas 8 NO se tocan: su suppervisot_id es NULL ("Sin supervisor") o
--   no coincide con el ecruiter_id del recruit homonimo, asi que ninguna
--   combinacion recruit/fila puede satisfacer el trigger. Requeriria
--   corregir primero suppervisot_id/ecruiter_id, que es una decision
--   operativa fuera del alcance de este backfill.
--
-- Reversibilidad:
--   SET id = NULL   (en esas 31 filas; el id nunca se modifico de un valor
--   que ya existia, siempre estaba en NULL).
-- ============================================================================

SET search_path = '';
SET client_encoding = 'UTF8';

UPDATE public.equipo_empowerlink
   SET id = 'bdd9bba7-e18b-4893-9851-ee0fbf1e43e4'::uuid
 WHERE participante_id = 'ae0361bf-4ffa-4770-8fd9-142c5fe1b701'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '725c0436-8205-4d07-a7bb-ebade840587b'::uuid
 WHERE participante_id = '6dbbb589-625a-462c-947c-0ef26071b9e7'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '6433e825-9582-4ac1-88a1-33f9007f1e55'::uuid
 WHERE participante_id = '9ef1c210-61e1-44a3-99a2-d4b829264127'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '89e45f94-467e-4094-8175-5a5b40f50495'::uuid
 WHERE participante_id = '0d68447b-4f07-4d20-b2d8-295ddfcf479f'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '6729873e-3818-4f40-9d94-eed96302077b'::uuid
 WHERE participante_id = 'cbdde0f9-0fba-4032-8b12-8a4ca63ed663'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = 'f3c71787-cd27-4ca9-8b47-572a75b9f898'::uuid
 WHERE participante_id = '44fcd608-f075-4d0f-b7a7-ec137aa5988c'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '4472a273-597a-4e0d-8591-a57f54b40c00'::uuid
 WHERE participante_id = '29622c9b-4aa7-4617-98b4-48d924017288'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '9d679b9b-1737-429a-8203-d6bf244a123c'::uuid
 WHERE participante_id = '48516855-ae28-48bc-a988-47e0e5b1ffad'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '3ea3a41c-02c0-499d-a2aa-52939b178303'::uuid
 WHERE participante_id = '34d0aa10-6486-45be-bade-5841a2f6b71d'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '0ff5ebbe-154d-4010-9d0b-fc43fc4c8bdd'::uuid
 WHERE participante_id = '47d17e1d-a939-47b6-b95c-a48bd74dcc38'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '05eee1b5-d7f9-4558-a8da-5e6b8979a778'::uuid
 WHERE participante_id = '4f8b24b4-00c6-4b84-89cb-72756c17e8d0'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '1f448ebd-5f4f-4b80-ade9-2a044da921f0'::uuid
 WHERE participante_id = '43e86312-a86c-4f3f-b145-57bfd62d1987'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '41584b3b-a042-4aa3-aeaf-285df40e8830'::uuid
 WHERE participante_id = 'd0e6e6ce-de00-41ba-a5b2-3cad3eb9d86c'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '9b525e58-8c9b-49f8-a35d-d838c8dec5fc'::uuid
 WHERE participante_id = '66b8dbef-9795-428b-85b7-13a1b6d514fc'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = 'e1642f42-9297-4f74-98e2-17da0d535596'::uuid
 WHERE participante_id = '50d2256d-6b9d-4360-b47b-686602736fc1'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '505eaa6e-bf4c-4e64-b1e0-09fd4cfbb002'::uuid
 WHERE participante_id = '3a628956-6846-4a1d-86d0-478e7f43dc80'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '2f188a89-89b7-42f8-aae3-cc0fbf8604d9'::uuid
 WHERE participante_id = '3fa1cbed-058f-4e17-a139-c2a92db2c511'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = 'aa4f0522-fc70-422b-a67e-fc64b3597720'::uuid
 WHERE participante_id = '2d2d49cf-3f9c-4462-8252-3ca601cc2778'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '3c50f85a-69aa-428d-8032-43c0d7e3cbe9'::uuid
 WHERE participante_id = '760af8a7-8018-4c9d-8958-679f7dc3706c'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '09e4f445-bfe5-4a76-9975-0ecaee8fd090'::uuid
 WHERE participante_id = 'aca36b5b-44a1-4558-9b31-f62c1fd3b928'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '97f2f60e-b5d6-462e-b99d-f218a1c3de55'::uuid
 WHERE participante_id = 'a9550249-e57f-4379-aae5-74eb59206dcb'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '4381ce74-82d4-4e35-a2de-fec7c4e933d6'::uuid
 WHERE participante_id = 'eb730d3a-38ce-48c5-9ace-2e6cb6741f71'::uuid
   AND id IS NULL;

UPDATE public.equipo_empowerlink
   SET id = '0ad0517c-6dcb-4de4-8fae-9f65912068e9'::uuid
 WHERE participante_id = 'aac32b31-84d8-4798-a66c-137231ebed89'::uuid
   AND id IS NULL;

RESET client_encoding;
RESET search_path;
