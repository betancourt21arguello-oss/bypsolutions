/**
 * Devuelve un par (cedula, correo) REAL de produccion para poder probar el
 * cruce de identidad del paso 1 sin inventar datos.
 *
 * Imprime solo datos de prueba: si el correo termina en @example.com no se usa,
 * porque en la base hay garbage de pruebas anteriores.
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

const filas = await (await fetch(`${U}/rest/v1/recruits?select=email,id_number&limit=300`, { headers: H })).json();

const utiles = filas.filter(
  (f) =>
    f.email &&
    /@/.test(f.email) &&
    !/@example\.(com|org)$/i.test(f.email) &&
    (f.id_number || "").replace(/\D/g, "").length >= 6
);

console.log(`filas con correo usable: ${utiles.length}\n`);

// Par A: correo real + su cedula. Servira para probar "misma cedula".
// Par B: correo real de UNA cedula, que se probara contra OTRA. Sirve para
// comprobar que el cruce se frena.
const a = utiles[0];
const b = utiles[utiles.length - 1];

console.log(JSON.stringify({
  mismoCorreo_mismaCedula: { cedula: a.id_number, email: a.email },
  mismoCorreo_otraCedula: { cedula: b.id_number, email: a.email },
  correoLibre: "aprobacion.cedula." + Date.now() + "@example.com",
}, null, 2));
