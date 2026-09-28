// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// Change this value before each deploy to track versions
// Format: v{major}.{minor}.{patch}-{date}
// Example: v1.0.0-20260813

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
export const APP_VERSION = "v2.3.0-20260928";


// Build timestamp (auto-generated, do not modify)
export const BUILD_TIMESTAMP = new Date().toISOString();