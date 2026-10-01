// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// Change this value before each deploy to track versions
// Format: v{major}.{minor}.{patch}-{date}
// Example: v1.0.0-20260813

// v2.4.1: HOTFIX de la firma del contrato, que estaba ROTA en produccion desde
// el deploy de la v2.4.0 (2026-09-30). Firmar fallaba siempre con:
//
//   POST /storage/v1/object/headmount_contracts/... 400 (Bad Request)
//   Upload a bucket "headmount_contracts" falló (400):
//   new row violates row-level security policy
//
// El paso 6 no era un problema de RLS mal configurado: la politica de INSERT del
// bucket estaba aplicada y era la correcta. La causa era `upsert: true` en
// `uploadFileToSupabase`. `upsert: true` no es "INSERT si no existe", Storage lo
// resuelve como `INSERT ... ON CONFLICT (bucket_id, name) DO UPDATE`, y esa
// sentencia esta sujeta a las politicas de RLS de la tabla COMPLETA. El bucket
// es de solo-INSERT (a proposito: es privado y nadie lo lee desde el navegador),
// asi que el ON CONFLICT no podia pasar.
//
// Medido en produccion con la anon key del candidato: sin `upsert` 200, con
// `upsert` 400. Mecanismo reproducido en scripts/_test_storage_upsert_rls.mjs.
//
// El arreglo NO fue abrir el bucket: dar SELECT a `anon` habria dejado leer los
// contratos firmados de todos los postulantes. Es no pedir upsert. Los nombres de
// los archivos ya llevan `Date.now()` + random, asi que no hay nada que
// reemplazar y INSERT a pelo es lo correcto.
//
// Sin esto, ningun candidato pudo firmar el contrato de comodato desde que salio
// la v2.4.0.
//
// v2.4.0: paso NUEVO (el 6 de 8) con el CONTRATO DE COMODATO del Headmount. Se
// firma antes del metodo de pago y antes de entrar a EmpowerLink, y es
// obligatorio: no hay forma de avanzar sin haberlo leido y firmado.
//
// El PDF firmado se genera en el NAVEGADOR con pdf-lib y se descarga el mismo
// instante en que el candidato firma. Ese MISMO archivo, mas la firma suelta,
// sube a un bucket privado y el panel de recruiters lo abre con un enlace
// temporal de una hora. Migracion 00058.
//
// Eso obliga a PARTIR el alta en dos: la firma se cuelga del `recruits.id`, asi
// que al entrar al paso del contrato se guarda la solicitud, y el metodo de
// pago quedo en el paso 7. Antes el alta ocurria una sola vez, al final.
//
// v2.3.0: una cédula que YA tiene `empowerlink_account_created_at` (o sea, ya
// completó el proceso y está en la etapa de examen) se lleva a una pantalla
// final nueva, `portal`, con el enlace a https://app.empowerlinkbpo.com/app.
// Antes esa rama caía en el paso `empowerlink`, que es el asistente para CREAR
// una cuenta nueva: el postulante ya dado de alta terminaba pidiendo el
// registro otra vez en vez de haciendo el examen. El texto también cambió, era
// un "contacta a tu supervisor" sin ninguna salida.
//
// Además, la pantalla `done` ahora ofrece el portal siempre, no solo cuando se
// logró persistir el marcado de cuenta creada.
export const APP_VERSION = "v2.4.1-20260930";


// Build timestamp (auto-generated, do not modify)
export const BUILD_TIMESTAMP = new Date().toISOString();