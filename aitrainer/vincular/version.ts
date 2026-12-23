// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// v1.0.0: portal simplificado del onboarding (versión de ayer): solo pide el
// correo, abre el popup de verificación de Field Motion, lo cierra solo al
// completarse y ejecuta minute-account-create en modo residencial (DEF7W6FZ)
// sin pedir contraseña (el servidor la genera). Publicado en
// /aitrainer/vincular/ y en /aitrainer/colaboradores/vincular/.
// v1.0.1: respaldo CORS — si el preflight directo a Supabase falla, la
// creación en Minute se reintenta vía la Pages Function proxy same-origin.
export const APP_VERSION = "v1.0.1-20261223";

export const BUILD_TIMESTAMP = new Date().toISOString();
