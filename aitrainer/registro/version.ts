// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// v1.0.0: primer formulario Tier 2 (/aitrainer/registro). Copia la experiencia
// de aitrainer/apply, sin los modulos de la integracion anterior. Guarda en
// public.equipo_tier2 mediante RPCs con id + form_token, sube los documentos a
// un bucket privado y agrega al contribuyente al roster de Train Them AI al
// finalizar.
// v1.1.0: reanudacion de solicitudes incomplete. Se guarda `progress_step` en
// cada avance y, al volver a ingresar la cedula, el formulario se rellena con
// lo ya guardado y salta al paso pendiente (incluido el aviso de firma).
export const APP_VERSION = "v1.1.0-20261103";

export const BUILD_TIMESTAMP = new Date().toISOString();
