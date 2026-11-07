/**
 * Busca en produccion una cedula en cada estado interesting del paso 0, para
 * probar los caminos de la UI con datos de verdad en vez de inventados.
 *
 * Los tres casos que importan:
 *   completa  -> empowerlink_account_created_at con valor
 *   pendiente -> account_created_at NULL pero con datos ya enviados
 *   vacia     -> account_created_at NULL y sin datos (postulacion a medias)
 */
import fs from "fs";

const env = fs.readFileSync(".env", "utf8").replace(/^\uFEFF/, "");
const g = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(k + "="))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const U = g("VITE_SUPABASE_URL");
const SVC = g("SUPABASE_SERVICE_ROLE_KEY");
const H = { apikey: SVC, Authorization: `Bearer ${SVC}` };

const filas = await (
  await fetch(
    `${U}/rest/v1/recruits?select=id_number,full_name,whatsapp,address,estado,email,` +
      `empowerlink_account_created_at,empowerlink_registration_error,empowerlink_registration_status&limit=300`,
    { headers: H }
  )
).json();

const conDatos = (f) => f.full_name || f.whatsapp || f.address || f.estado;

const completa = filas.find(
  (f) => f.empowerlink_account_created_at && conDatos(f) && !f.empowerlink_registration_error
);
const conError = filas.find((f) => f.empowerlink_registration_error);
const pendiente = filas.find((f) => !f.empowerlink_account_created_at && conDatos(f) && !f.empowerlink_registration_error);
const vacia = filas.find((f) => !f.empowerlink_account_created_at && !conDatos(f));

const fmt = (f) =>
  f ? { cedula: f.id_number, nombre: f.full_name, tieneEmail: Boolean(f.email), estado: f.empowerlink_registration_status } : null;

console.log(JSON.stringify({
  completa: fmt(completa),
  conError: fmt(conError),
  pendiente: fmt(pendiente),
  vacia: fmt(vacia),
}, null, 2));
