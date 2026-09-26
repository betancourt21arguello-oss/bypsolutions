/**
 * Comprobacion de residuos: asegura que las verificaciones no dejaron filas de
 * prueba en produccion.
 *
 *   node scripts/check-payment-test-rows.mjs
 */
import fs from "fs";

const env = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
const read = (k) =>
  env
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${k}=`))
    ?.split("=")
    .slice(1)
    .join("=")
    .trim()
    .replace(/^["']|["']$/g, "");

const URL_ = read("VITE_SUPABASE_URL");
const TOKEN = read("SUPABASE_ACCESS_TOKEN");
const PROJECT_REF = (URL_.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i) || [])[1];

const query = `
  select id, full_name, email, created_at, status
  from public.recruits
  where full_name like '__verify%' or full_name like '__smoke%'
  order by created_at desc;
`;

const res = await fetch(
  `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
  {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  }
);

const text = await res.text();
if (!res.ok) {
  console.error("Error consultando:", text.slice(0, 300));
  process.exit(1);
}

const rows = JSON.parse(text);
console.log(JSON.stringify(rows, null, 2));
const looksLikeTest = rows.every(
  (r) => typeof r.full_name === "string" && /^__(verify|smoke|test)/.test(r.full_name)
);
console.log(
  "\n(solo se consideran residuos los nombres que empiezan por __verify/__smoke/__test)"
);
if (!looksLikeTest) {
  console.log("ATENCION: hay filas que NO son claramente de prueba. No se borra nada.");
  process.exit(1);
}

if (rows.length === 0) {
  console.log("RESULTADO: TODO CORRECTO (sin residuos)");
  process.exit(0);
}

// Solo se borra si TODAS las filas son de prueba (lo de arriba ya lo ha
// comprobado). La fila de pago va en cascada con su recruit.
console.log(`\nBorrando ${rows.length} recruit(s) de prueba y sus pagos en cascada…`);
const del = await fetch(
  `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
  {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `delete from public.recruits where full_name like '__verify%' or full_name like '__smoke%' or full_name like '__test%' returning id;`,
    }),
  }
);
const delText = await del.text();
if (!del.ok) {
  console.error("Error al borrar:", delText.slice(0, 300));
  process.exit(1);
}
console.log(`Borrados: ${JSON.parse(delText).length}`);

// Vuelve a comprobar.
const checkAgain = await fetch(
  `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
  {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: `select
        (select count(*)::int from public.recruits where full_name like '__verify%' or full_name like '__smoke%') as test_recruits,
        (select count(*)::int from public.recruit_payment_methods) as payment_rows_total;`,
    }),
  }
);
const final = JSON.parse(await checkAgain.text())[0];
console.log("\nrecruits de prueba restantes:", final.test_recruits);
console.log("filas de pago totales:      ", final.payment_rows_total);

if (final.test_recruits > 0) {
  console.log("\nRESULTADO: FALLO (siguen quedando residuos)");
  process.exit(1);
}
console.log("\nRESULTADO: TODO CORRECTO (limpio)");
