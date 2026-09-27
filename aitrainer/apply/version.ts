// ============================================
// APP VERSION - Update this with each deploy
// ============================================
// Change this value before each deploy to track versions
// Format: v{major}.{minor}.{patch}-{date}
// Example: v1.0.0-20260813

// v2.2.0: paso 0 "Cédula de Identidad" (busca postulación previa) y paso 1
// "correo" antes del aviso de dispositivo. El lookup normaliza la cédula a
// dígitos porque en la base está escrita de cinco formas distintas, y hay 20
// cédulas con filas repetidas. Ver migración 20240101000054.
export const APP_VERSION = "v2.2.0-20260927";


// Build timestamp (auto-generated, do not modify)
export const BUILD_TIMESTAMP = new Date().toISOString();