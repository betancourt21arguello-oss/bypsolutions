/**
 * Backfill: crea la fila de metodo de pago de los recruits que todavia no
 * tienen una, y saca el link del portal para cada uno.
 *
 * POR QUE HACE FALTA ESTO
 * -----------------------
 * La tabla `recruit_payment_methods` nace con la migracion 00049, y la fila
 * (con su `payment_token`) la crea el formulario al enviarse. Los recruits que
 * ya existian se registraron ANTES de esa migracion, asi que ninguno tiene
 * fila y por tanto ninguno tiene token: para ellos el link
 * `?id=<uuid>&t=<token>` todavia no se puede construir.
 *
 * Este script crea esas filas (sin binance_id, en estado 'pending') para que el
 * panel de recruiters y este listado ya puedan trabajar con todos.
 *
 * Es IDEMPOTENTE: usa ON CONFLICT (recruit_id) DO NOTHING, asi que se puede
 * ejecutar las veces que haga falta sin duplicar nada ni pisar a quien ya
 * mando su ID.
 *
 *   node scripts/generate-payment-links.mjs                 # backfill + listado
 *   node scripts/generate-payment-links.mjs --no-write     # solo muestra
 *   node scripts/generate-payment-links.mjs --recruiter daniela
 *   node scripts/generate-payment-links.mjs --out links.txt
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

if (!TOKEN || !PROJECT_REF) {
  console.error("Faltan SUPABASE_ACCESS_TOKEN y/o VITE_SUPABASE_URL en .env.");
  process.exit(1);
}

// BARRA FINAL OBLIGATORIA en el enlace.
//
// Se sirve el mismo bundle en `addpaymentmethod/index.html`, y Cloudflare
// normaliza esa ruta a `/addpaymentmethod/` (con 308). Si el link va sin la
// barra, el navegador recibe ese 308 y lo sigue, asi que funciona igual... pero
// algunos clientes de WhatsApp y de/API no lo siguen, y el candidato acaba
// viendo la landing. Con la barra no hay redireccion de por medio.
const PORTAL = "https://bypsolutionsbpo.com/aitrainer/apply/addpaymentmethod/";

const args = process.argv.slice(2);
const doWrite = !args.includes("--no-write");
const outIdx = args.indexOf("--out");
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
const recIdx = args.indexOf("--recruiter");
const recFilter = recIdx >= 0 ? args[recIdx + 1] : null;

async function sql(query) {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    }
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 400)}`);
  return JSON.parse(text);
}

// 1. Cuantos recruits hay y cuantos sin fila de pago.
const before = await sql(`
  select
    (select count(*)::int from public.recruits) as total,
    (select count(*)::int from public.recruit_payment_methods) as con_fila;
`);

console.log(`recruits totales: ${before[0].total}`);
console.log(`con fila de pago: ${before[0].con_fila}`);
console.log(`sin fila de pago: ${before[0].total - before[0].con_fila}`);

// 2. Backfill. ON CONFLICT DO NOTHING: no duplica y no toca a quien ya envio
//    su Binance ID (esas filas ya existen y se quedan como estan).
if (doWrite) {
  const created = await sql(`
    insert into public.recruit_payment_methods as pm (
      recruit_id, full_name, id_number, email, method, binance_id,
      status, skipped, source, recruiter_id
    )
    select
      r.id,
      r.full_name,
      r.id_number,
      r.email,
      'binance',
      null,
      'pending',
      false,
      'backfill',
      r.recruiter_id
    from public.recruits r
    where not exists (
      select 1 from public.recruit_payment_methods p
      where p.recruit_id = r.id
    )
    on conflict (recruit_id) do nothing
    returning recruit_id;
  `);
  console.log(`\nfilas creadas: ${created.length}`);
} else {
  console.log("\n(--no-write: no se escribe nada)");
}

// 3. Listado con el link ya armado.
//
// La tabla se lee con LEFT JOIN porque en `--no-write` todavia no hay filas y
// el token no existiria. En ese caso `payment_token` sale NULL y el link se
// marca como "(aun sin token: ejecuta el backfill)".
const rows = await sql(`
  select
    r.id::text            as recruit_id,
    r.full_name,
    r.status              as recruit_status,
    r.email,
    r.whatsapp,
    rc.full_name          as recruiter,
    rc.alias              as recruiter_alias,
    pm.status             as pago_status,
    pm.binance_id,
    pm.locked,
    pm.payment_token
  from public.recruits r
  left join public.recruit_payment_methods pm on pm.recruit_id = r.id
  left join public.recruiters rc on rc.id = r.recruiter_id
  order by rc.full_name nulls last, r.full_name
`);

const filtered = recFilter
  ? rows.filter(
      (r) =>
        (r.recruiter_alias || "").toLowerCase() === recFilter.toLowerCase() ||
        (r.recruiter || "").toLowerCase().includes(recFilter.toLowerCase())
    )
  : rows;

const lines = [];
lines.push("=".repeat(78));
// Sin acentos ni em-dash: el archivo se abre a veces en un bloc de notas de
// Windows, y un caracter multibyte sale como "â€”" en pantalla.
lines.push("LINKS DE METODO DE PAGO (Binance ID) - ByP Solutions");
lines.push("=".repeat(78));
lines.push(`Generado: ${new Date().toISOString().slice(0, 16)}`);
lines.push(`Recruits: ${filtered.length}`);
lines.push("");
lines.push("Formato: Nombre | WhatsApp | Estado | Link");
lines.push("");

let lastRec = null;
for (const r of filtered) {
  if (r.recruiter !== lastRec) {
    lastRec = r.recruiter;
    lines.push("");
    lines.push(`--- ${r.recruiter || "Sin recruiter"}${
      r.recruiter_alias ? ` (alias: ${r.recruiter_alias})` : ""
    } ---`);
  }
  const link = r.payment_token
    ? `${PORTAL}?id=${r.recruit_id}&t=${r.payment_token}`
    : `${PORTAL}?id=${r.recruit_id}&t=AUN_NO_TIENE_TOKEN`;
  const estado = !r.payment_token
    ? "SIN FILA (ejecuta el backfill)"
    : r.pago_status === "submitted"
      ? `YA ENVIO (${r.locked ? "bloqueado" : "editable"})`
      : r.pago_status === "skipped"
        ? "omitia"
        : "pendiente";
  lines.push(`  ${(r.full_name || "").trim()}`);
  lines.push(`    tel:  ${r.whatsapp || "-"}`);
  lines.push(`    estado: ${estado}`);
  lines.push(`    ${link}`);
  lines.push("");
}

const report = lines.join("\n");
console.log("\n" + report);

if (outFile) {
  fs.writeFileSync(outFile, report, "utf8");
  console.log(`\nListado escrito en: ${outFile}`);
}
