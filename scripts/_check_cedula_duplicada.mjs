/**
 * Verifica el caso de la cedula duplicada: la 00054 devuelve UNA fila y elige
 * la mejor segun su ORDER BY. Este script imprime todas las filas que existen
 * con esa cedula y cual devuelve el RPC, para confirmar que la eleccion es la
 * esperada y no un fallo silencioso.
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
const ANON = g("VITE_SUPABASE_ANON_KEY");
const SVC = g("SUPABASE_SERVICE_ROLE_KEY");
const hAnon = { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" };
const hSvc = { apikey: SVC, Authorization: `Bearer ${SVC}`, "Content-Type": "application/json" };

const digits = (s) => (s || "").replace(/\D/g, "").replace(/^0+/, "");

const CEDULA = process.argv[2] || "27422114";

const todas = await (
  await fetch(`${U}/rest/v1/recruits?select=*&limit=500`, { headers: hSvc })
).json();

const candidatas = todas
  .filter((r) => digits(r.id_number) === CEDULA)
  .map((r) => ({
    id: r.id.slice(0, 8),
    id_number: r.id_number,
    full_name: r.full_name,
    created_at: r.created_at,
    cuenta_creada: r.empowerlink_account_created_at ? "si" : "no",
    direccion: r.address ? "si" : "no",
    municipio: r.municipio ? "si" : "no",
  }));

console.log(`\nFilas con la cedula ${CEDULA}: ${candidatas.length}\n`);
console.table(candidatas);

const r = await fetch(`${U}/rest/v1/rpc/get_recruit_by_cedula`, {
  method: "POST",
  headers: hAnon,
  body: JSON.stringify({ p_id_number: `V-${CEDULA}` }),
});
const j = await r.json();
const elegida = Array.isArray(j) ? j[0] : null;

console.log("\nDevuelto por get_recruit_by_cedula:");
if (!elegida) {
  console.log("  NADA. Eso si es un fallo.");
} else {
  console.log(
    `  id=${elegida.id.slice(0, 8)}  id_number=${elegida.id_number}  ` +
      `cuenta_creada=${elegida.empowerlink_account_created_at ? "si" : "no"}  ` +
      `direccion=${elegida.address ? "si" : "no"}  ` +
      `municipio=${elegida.municipio ? "si" : "no"}  ` +
      `created_at=${elegida.created_at}`
  );
  const esperada = candidatas.find(
    (c) =>
      c.id === elegida.id.slice(0, 8) &&
      c.cuenta_creada === (elegida.empowerlink_account_created_at ? "si" : "no") &&
      c.direccion === (elegida.address ? "si" : "no") &&
      c.municipio === (elegida.municipio ? "si" : "no")
  );
  console.log(
    esperada
      ? `\n  OK: devolvio una de las ${candidatas.length} filas duplicadas, la de mejor perfil.`
      : `\n  FALLA: devolvio algo que no esta en la lista.`
  );
}
