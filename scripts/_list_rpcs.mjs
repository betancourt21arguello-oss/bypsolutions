/**
 * Lista los RPCs realmente desplegados en produccion (espejo del OpenAPI de
 * PostgREST) y los compara con los que espera el formulario de postulacion.
 *
 * Sirve para no confiar en la carpeta supabase/migrations: lo que importa es lo
 * que esta aplicado en la base, que puede ir por detras.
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

const headers = {
  apikey: SVC,
  Authorization: `Bearer ${SVC}`,
  Accept: "application/openapi+json, application/json",
};

const r = await fetch(`${U}/rest/v1/`, { headers });
if (!r.ok) {
  console.error("No se pudo leer el OpenAPI:", r.status, (await r.text()).slice(0, 300));
  process.exit(1);
}

const spec = await r.json();
const rutas = Object.keys(spec.paths || {})
  .map((p) => p.replace(/^\/rpc\//, ""))
  .filter(Boolean)
  .sort();

console.log(`RPCs desplegados en produccion (${rutas.length}):\n`);
for (const n of rutas) console.log("  " + n);

const ESPERADOS = {
  "get_recruit_by_cedula": "buscar postulante por cedula (paso 0)",
  "get_recruit_by_email": "buscar postulante por correo (paso 0b)",
  "create_recruit_initial": "crear fila inicial cedula+email (paso 0b)",
  "update_recruit_personal_data": "guardar datos personales (paso 2)",
  "get_empowerlink_registration_status": "estado de alta en EmpowerLink",
  "get_recruit_by_id": "referido por ?referido=",
  "search_recruits": "autocompletado de referido",
  "get_recruiter_by_alias": "recrutador por ?reclutador=",
  "submit_application": "alta final de la postulacion",
  "upsert_payment_method_on_apply": "metodo de pago desde el formulario",
  "get_payment_method": "portal de metodo de pago (GET)",
  "submit_payment_method": "portal de metodo de pago (POST)",
  "mark_empowerlink_account_created": "marcar cuenta creada",
};

console.log(`\nCobertura del flujo de postulacion:\n`);
const faltan = [];
for (const [n, nota] of Object.entries(ESPERADOS)) {
  const ok = rutas.includes(n);
  console.log(`  ${ok ? "OK   " : "FALTA"}  ${n.padEnd(38)} ${nota}`);
  if (!ok) faltan.push(n);
}

if (faltan.length) {
  console.log(`\nFaltan ${faltan.length}: ${faltan.join(", ")}`);
  process.exitCode = 2;
} else {
  console.log("\nTodo el flujo esta desplegado.");
}
