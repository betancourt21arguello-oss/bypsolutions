// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// v1.0.0: portal público /aitrainer/create-account. Formulario mínimo
// (correo, contraseña y código de organización) que crea la cuenta de Minute
// llamando a la Edge Function minute-account-create en modo directo.
// v1.0.1: respaldo CORS — si el preflight directo a Supabase falla, el portal
// reintenta contra la Pages Function proxy same-origin
// (/aitrainer/create-account/api/minute-account-create).
export const APP_VERSION = "v1.0.1-20261223";

export const BUILD_TIMESTAMP = new Date().toISOString();
