/**
 * Reproduce el fallo de `headmount_contracts` desde el LADO DEL CLIENTE, con la
 * misma `anon` key que usa el navegador del candidato.
 *
 * Por que existe: la politica de INSERT del bucket esta aplicada y es correcta
 * (`bucket_id = 'headmount_contracts'`), asi que leer `pg_policies` no explica el
 * 400 "new row violates row-level security policy". Lo unico que separa las dos
 * versiones del cliente es `upsert: true`, asi que hay que probar ESO.
 *
 * NO borra nada del repo ni del bucket: el upload de prueba se hace en una
 * carpeta `probe/` y se limpia al final con la service role.
 *
 * Uso: node scripts/_probe_headmount_upload.mjs
 */
import fs from "fs";
import { createClient } from "@supabase/supabase-js";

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

const URL = g("VITE_SUPABASE_URL");
const ANON = g("VITE_SUPABASE_ANON_KEY");
const SERVICE = g("SUPABASE_SERVICE_ROLE_KEY") || g("SUPABASE_SECRET_KEY");

// 1x1 PNG transparente. Lo minimo que Storage acepte como imagen real.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const BUCKET = "headmount_contracts";

const anon = createClient(URL, ANON);
const admin = createClient(URL, SERVICE);

const sello = `${Date.now()}_probe`;

/** Sube y devuelve lo que respondio el servidor, sin lanzar. */
async function intentar(nombre, path, file, opts) {
  const { error } = await anon.storage.from(BUCKET).upload(path, file, opts);
  const status = error?.status ?? (error ? "?" : 200);
  console.log(
    `${error ? "FAIL" : "PASS"}  ${nombre}` +
      (error ? ` :: [${status}] ${error.message}` : " :: 200")
  );
  return !error;
}

console.log(`bucket=${BUCKET}  proyecto=${URL}\n`);

// A. Tal cual lo llama el formulario: upsert true.
await intentar(
  "upload upsert=true (como el formulario)",
  `probe/${sello}_a.png`,
  new File([PNG], "a.png", { type: "image/png" }),
  { cacheControl: "3600", upsert: true }
);

// B. Sin upsert. Sirve de control: si este pasa y A no, el problema es el upsert.
await intentar(
  "upload upsert=false (control)",
  `probe/${sello}_b.png`,
  new File([PNG], "b.png", { type: "image/png" }),
  { cacheControl: "3600", upsert: false }
);

// C. Reintento de A sobre un objeto YA existente. Un upsert nunca habia llegado
// a escribir, asi que se crea de nuevo, pero deja Covered el caso real.
await intentar(
  "upsert=true sobre objeto existente",
  `probe/${sello}_a.png`,
  new File([PNG], "a2.png", { type: "image/png" }),
  { cacheControl: "3600", upsert: true }
);

// D. Con el prefijo duplicado que genera `uploadContractFiles`
// (`headmount_contracts/<uuid>/firma-...`), que es la ruta que falla en el log.
await intentar(
  "upsert=true con prefijo del bucket (ruta real del fallo)",
  `headmount_contracts/probe/${sello}_d.png`,
  new File([PNG], "d.png", { type: "image/png" }),
  { cacheControl: "3600", upsert: true }
);

// E. LO QUE HACE EL CODIGO YA ARREGLADO: sin pasar `upsert` en absoluto.
// `uploadFileToSupabase` ahora lo deja en `false` por defecto, asi que la
// llamada real no manda la propiedad. Este es el caso que importa: si pasa,
// el 400 del log esta resuelto.
const { error: errE } = await anon.storage
  .from(BUCKET)
  .upload(
    `headmount_contracts/probe/${sello}_e.png`,
    new File([PNG], "e.png", { type: "image/png" }),
    { cacheControl: "3600" }
  );
console.log(
  `${errE ? "FAIL" : "PASS"}  upload SIN la propiedad upsert (lo que hace el codigo arreglado)` +
    (errE ? ` :: [${errE.status ?? "?"}] ${errE.message}` : " :: 200")
);

// Limpieza.
//
// OJO: `list()` devuelve SOLO el nombre del archivo, sin la carpeta, asi que los
// objetos de las dos carpetas NO se pueden mezclar en una sola llamada a
// `remove`: hay que volver a prefijar cada uno con la carpeta de la que salio.
// La primera version mezclaba las dos listas y ademas usaba `.find()` (un solo
// elemento), asi que borraba un objeto de mas y dejaba el resto. Esto deja el
// bucket limpio de verdad, que es lo que hace falta para que el sondeo se pueda
// repetir sin ir acumulando basura.
const CARPETAS = ["probe", "headmount_contracts/probe"];
let borrados = 0;
for (const carpeta of CARPETAS) {
  const { data: lista } = await admin.storage.from(BUCKET).list(carpeta, { limit: 100 });
  const mios = (lista ?? []).map((o) => `${carpeta}/${o.name}`).filter((p) => p.includes(sello));
  if (!mios.length) continue;
  const { error } = await admin.storage.from(BUCKET).remove(mios);
  if (error) console.log(`\nAVISO limpiando "${carpeta}": ${error.message}`);
  else borrados += mios.length;
}
if (borrados) console.log(`\nlimpieza: ${borrados} objeto(s) de prueba borrados del bucket`);
console.log("fin del sondeo");
