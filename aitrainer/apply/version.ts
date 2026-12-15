// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// Change this value before each deploy to track versions
// Format: v{major}.{minor}.{patch}-{date}
// Example: v1.0.0-20260813

// v2.6.1: BOTON DISCRETO PARA RESTABLECER EL FORMULARIO.
//
// Debajo del pie del wizard (fuera de la tarjeta del paso) aparece un boton
// pequeno, con icono de deshacer, texto completo y una linea de ayuda. Primer
// clic: pide confirmacion; segundo clic: borra `byp_apply_draft`,
// `byp_apply_step`, `byp_apply_application_id` y `byp_apply_minute_token`,
// limpia todo el estado de React y vuelve al paso 0. Conserva lo que no
// escribio el candidato: reclutador/referido del link, user agent, IP y la URL
// cacheada del reclutador. Cancela el auto-avance pendiente y descarta las
// respuestas de red que lleguen tarde. No se muestra en las pantallas
// terminales (`done`, `portal`, `closed`), que ya limpian su rastro solas.
//
// v2.6.0: ACTUALIZACION FORZADA EN MOVILES + ARREGLO DE APROBACION DE REFERIDOS.
//
// 1. AUTO-UPDATE. El apply se sirve como un unico index.html con todo el bundle
//    inline, y los navegadores in-app (WhatsApp, Instagram, Facebook) se
//    quedaban con una copia vieja. Ahora cada acceso pide
//    /aitrainer/apply/version.json sin cache y compara `buildId` contra el
//    <meta name="app-build-id"> inyectado al compilar (scripts/apply-build-meta.js).
//    Si no coincide, limpia service workers/Cache Storage y recarga con ?_v=...
//    Ademas public/_headers marca el HTML del apply como no-store. Ver
//    autoUpdate.ts.
//
// 2. APROBAR REFERIDO. `aprobar_referido` fallaba siempre porque insertaba en
//    public.recruits sin `phone_model`, columna NOT NULL sin DEFAULT. Ahora
//    rellena phone_model/full_name, resuelve recruiter_id por alias y, si el
//    candidato ya existe por id/cedula/whatsapp/email, fusiona los datos del
//    referido en vez de fallar o duplicar. Migracion
//    20261103000001_fix_aprobar_referido.sql.
//
// v2.5.1: TRES CAMBIOS PEDIDOS EL 2026-10-01.
//
// 1. EQUIPO. El Galaxy que el navegador reporta como "SM-S942B/DS" (Galaxy S26
//    o S25 FE, dual-SIM) ya no depende de que el sufijo de variante no rompa la
//    comparacion. Se normaliza el modelo antes de clasificarlo (se corta en "/"
//    y se pasa a mayusculas), asi que "SM-S942B/DS", "SM-S942B" y "sm-s942b"
//    caen en el mismo prefijo "SM-S942", que esta en la whitelist. Ver
//    `normalizarModelo` en device-check.ts.
//
// 2. COOKIES. El portal de EmpowerLink, servido por el proxy /empowerlink/*,
//    enviaba a su Supabase la evidencia 'cookies_registro' SIN haber mostrado
//    banner (el banner vivia en assets/js/analytics.js, que el proxy no sirve
//    por pedido del cliente). Ahora el bridge inyectado muestra un aviso de
//    cookies y SOLO deja pasar esa evidencia si el usuario acepta de forma
//    explicita; sin decision, no se firma nada.
//
// 3. WHITELIST DEL PORTAL. El proxy garantiza que la lista de equipos del
//    portal (el objeto SAM_OK, inline en validacion.html y mantenido por el
//    cliente) incluya siempre la familia S942/S947/S948, para no depender de
//    que se acuerden de anadir el modelo al otro lado.
//
// v2.5.0: DOS CAMBIOS EN EL PASO 5 Y EL 6 DEL FORMULARIO.
//
// 1. Ya NO se le entrega ningun PDF al candidato. Se quitan las cuatro cosas que
//    lo ofrecian: el aviso "Al continuar te descargas una copia...", el rotulo
//    "Version comodato-headmount-v1", el boton "Abrir el contrato en PDF" y la
//    descarga automatica del PDF firmado. El PDF se SIGUE generando y subiendo a
//    Storage, porque es el documento que lee el panel de recruiters y el registro
//    legal de la firma; lo unico que se quito es la copia del candidato.
//
// 2. TERCER checkbox de consentimiento, debajo del de WhatsApp: aceptar reportar
//    a diario los check-ins y check-outs, y avisar las incidencias que impidan
//    cumplir la meta. Es obligatorio y sin el no se avanza. Se guarda en sus
//    propias columnas (`daily_checkin_accepted` / `_at`, migracion 00059), que
//    ademas entran en el gate que decide si la postulacion queda lista o pasa a
//    revision.
//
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
export const APP_VERSION = "v2.6.1-20261215";


// Build timestamp (auto-generated, do not modify)
export const BUILD_TIMESTAMP = new Date().toISOString();