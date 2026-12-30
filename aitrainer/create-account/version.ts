// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// v2.0.0: el portal pasa a crear cuentas con sufijo para correos que ya están
// en minute_credenciales (correo + sufijo + organización, misma clave) y las
// deja vinculadas. La versión anterior (correo, contraseña y código) vive en
// /aitrainer/create-account/new (aitrainer/create-account/new/).
export const APP_VERSION = "v2.0.0-20261230";

export const BUILD_TIMESTAMP = new Date().toISOString();
