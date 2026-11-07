/**
 * Prueba el lookup de cedula con los formatos sucios que hay en produccion.
 *
 * Toma cedulas reales de la tabla, busca por la version CON prefijo 'V-' y
 * comprueba que las dos escrituras caen en la misma fila. Ese es el caso que
 * fallaba antes de la 00054.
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

// Candidatos con cada formato sucio que existe en la base.
const filas = await (
  await fetch(`${U}/rest/v1/recruits?select=id,id_number,full_name&limit=200`, { headers: hSvc })
).json();
if (!Array.isArray(filas)) {
  console.error("no se pudo leer recruits:", JSON.stringify(filas).slice(0, 300));
  process.exit(1);
}

const formatos = [
  { etiqueta: "solo digitos", build: (d) => d },
  { etiqueta: "V-12345678", build: (d) => `V-${d}` },
  { etiqueta: "V12345678", build: (d) => `V${d}` },
  { etiqueta: "V 12345678", build: (d) => `V ${d}` },
];

let ok = 0;
let mal = 0;

for (const d of [...new Set(filas.map((f) => digits(f.id_number)).filter(Boolean))].slice(0, 6)) {
  const esperada = filas.find((f) => digits(f.id_number) === d);
  const res = [];
  for (const { etiqueta, build } of formatos) {
    const r = await fetch(`${U}/rest/v1/rpc/get_recruit_by_cedula`, {
      method: "POST",
      headers: hAnon,
      body: JSON.stringify({ p_id_number: build(d) }),
    });
    const j = r.ok ? await r.json() : null;
    const fila = Array.isArray(j) ? j[0] : null;
    const acierta = fila && fila.id === esperada.id;
    res.push(`${acierta ? "OK  " : "FALLA"} ${etiqueta}`);
    if (acierta) ok++;
    else mal++;
  }
  console.log(`\ncedula guardada como "${esperada.id_number}" (id ${esperada.id.slice(0, 8)}):`);
  console.log(`  busca "${d}" -> ${res.join(" | ")}`);
}

console.log(`\n=== ${ok} aciertos, ${mal} fallos ===`);

// El binding de correo: un correo real no debe filtrar PII, solo el veredicto.
const conEmail = filas.find(() => true);
const r = await fetch(`${U}/rest/v1/rpc/check_email_cedula_binding`, {
  method: "POST",
  headers: hAnon,
  body: JSON.stringify({ p_email: "no.existe.esta.correo@example.com", p_cedula_digits: "12345678" }),
});
console.log("\nbinding de correo inexistente:", JSON.stringify(await r.json()));

const cols = await (
  await fetch(`${U}/rest/v1/recruits?select=email&limit=50`, { headers: hSvc })
).json();
const conCorreo = cols.find((c) => c.email);
if (conCorreo) {
  const d = digits(
    (await (
      await fetch(`${U}/rest/v1/recruits?select=id_number&email=eq.${encodeURIComponent(conCorreo.email)}&limit=1`, {
        headers: hSvc,
      })
    ).json())[0]?.id_number
  );
  const rb = await fetch(`${U}/rest/v1/rpc/check_email_cedula_binding`, {
    method: "POST",
    headers: hAnon,
    body: JSON.stringify({ p_email: conCorreo.email, p_cedula_digits: d }),
  });
  console.log("binding de correo real con la MISMA cedula:", JSON.stringify(await rb.json()));

  const rb2 = await fetch(`${U}/rest/v1/rpc/check_email_cedula_binding`, {
    method: "POST",
    headers: hAnon,
    body: JSON.stringify({ p_email: conCorreo.email, p_cedula_digits: "99999999" }),
  });
  console.log("binding de correo real con OTRA cedula:  ", JSON.stringify(await rb2.json()));
}

process.exitCode = mal ? 1 : 0;
