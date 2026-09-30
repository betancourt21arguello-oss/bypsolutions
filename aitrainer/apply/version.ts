// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// Change this value before each deploy to track versions
// Format: v{major}.{minor}.{patch}-{date}
// Example: v1.0.0-20260813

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
export const APP_VERSION = "v2.4.0-20260930";


// Build timestamp (auto-generated, do not modify)
export const BUILD_TIMESTAMP = new Date().toISOString();