/**
 * PRUEBA END-TO-END de la firma del contrato de comodato, en PRODUCCION.
 *
 * Que prueba, y por que hace falta una tan grande
 * -------------------------------------------------
 * Los tests que ya habian (PGlite, sondeo del bucket) comprueban las piezas:
 * que la politica es correcta, que el upload sin `upsert` devuelve 200. Lo que
 * NO comprueban es que las piezas encajen: que el `recruits.id` que devuelve el
 * alta se pueda usar tal cual en la ruta del bucket, que la firma y el PDF
 * suban con el nombre que el RPC espera, y que el RPC acepte la firma con la
 * cedula correcta.
 *
 * Esta prueba hace EXACTAMENTE lo que hace `firmarContrato` en App.tsx, con la
 * misma anon key y las mismas funciones:
 *
 *   1. alta por `submit_application`  (de ahi sale el recruit_id)
 *   2. subir la firma PNG   -> headmount_contracts/<uuid>/firma-<sello>.png
 *   3. subir el PDF firmado -> headmount_contracts/<uuid>/contrato-<sello>.pdf
 *   4. `sign_headmount_contract` con la CEDULA de esa misma postulacion
 *   5. comprobar que la fila quedo firmada y con candado
 *
 * Y ademas comprueba que la FIRMA de OTRO recruit se rechaza, que es la garantia
 * de que esto no abrio un agujero.
 *
 * LIMPIA TODO al final: borra los objetos del bucket, la fila del contrato y el
 * recruit de prueba. Si algo revienta, tambien limpia (finally).
 *
 * Uso: node scripts/_verify_contract_sign_e2e.mjs
 */
import fs from "fs";
import { createClient } from "@supabase/supabase-js";
import { construirFirmaPng } from "./_firma_png.mjs";
import { buildSignedContractPdf } from "../aitrainer/apply/contractPdf.ts";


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

/** El cliente con el que firma el CANDIDATO: rol `anon`, sin sesion. */
const anon = createClient(URL, ANON);
/** El de la limpieza: service role, que es el unico que borra. */
const admin = createClient(URL, SERVICE);
const BUCKET = "headmount_contracts";


// Cedula de prueba: 89999999 no es de nadie, y el sufijo aleatorio evita que
// colisione con una postulacion real si el script se corre dos veces.
const CEDULA = `V-89999${String(Date.now()).slice(-3)}`;
const NOMBRE = "PRUEBA AUTOMATICA NO ES REAL";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

/** Los mismos bytes que `uploadFileToSupabase` arma. */
const toFile = (bytes, nombre, tipo) =>
  new File([bytes.slice().buffer], nombre, { type: tipo });

/**
 * Copia EXACTA de `uploadFileToSupabase` con el fix aplicado.
 *
 * Se reimplementa aqui a proposito, en vez de importar el modulo: el modulo
 * real lee `import.meta.env`, que Node no tiene. Lo que se prueba es la
 * LLAMADA (bucket, ruta, bytes, opciones), que es donde estaba el bug, y no la
 * forma de leer la URL de Supabase.
 */
async function subir(bucket, path, file) {
  const { error } = await anon.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: false, // <- el fix. Antes era `true` y devolvia 400.
  });
  if (error) throw new Error(`Upload "${path}" fallo (${error.status ?? "?"}): ${error.message}`);
  return path;
}

let recruitId = null;
const objetos = [];

try {
  // --- 1. El alta, que es de donde sale el recruit_id ---------------------
  // `daily_checkin_accepted: true` es el TERCER checkbox del paso 5 (migracion
  // 00059). Se manda aqui para comprobar en el mismo recorrido que la columna
  // existe, que el RPC la guarda y que el gate de los tres consentimientos deja
  // la postulacion en 'awaiting_user_form'.
  const { data: id, error: errAlta } = await anon.rpc("submit_application", {
    p_data: {
      full_name: NOMBRE,
      id_number: CEDULA,
      phone_model: "iPhone 13",
      email: "prueba-automatica@example.invalid",
      adult_confirmed: true,
      empowerlink_consent_accepted: true,
      empowerlink_commitment_accepted: true,
      daily_checkin_accepted: true,
      created_at: new Date().toISOString(),
    },
  });
  if (errAlta) throw new Error(`submit_application fallo: ${errAlta.message}`);
  recruitId = id;
  ok("1. el alta devolvio un recruit_id", Boolean(recruitId), String(recruitId));

  // El tercer checkbox llego a la base, con su fecha y sin romper el gate.
  const leido = await admin
    .from("recruits")
    .select("daily_checkin_accepted, daily_checkin_accepted_at, empowerlink_registration_status")
    .eq("id", recruitId)
    .single();
  const f = leido.data;
  ok(
    "1b. el TERCER checkbox se guardo con su fecha",
    f?.daily_checkin_accepted === true && Boolean(f?.daily_checkin_accepted_at),
    `acepto=${f?.daily_checkin_accepted} cuando=${f?.daily_checkin_accepted_at}`
  );
  ok(
    "1c. con los tres consentimientos la postulacion queda lista",
    f?.empowerlink_registration_status === "awaiting_user_form",
    String(f?.empowerlink_registration_status)
  );

  // --- 2. Los dos archivos, con la firma realmente dibujada ---------------
  // No se manda un PNG de mentira: `buildSignedContractPdf` hace `embedPng`,
  // asi que un archivo invalido reventaria aqui y el test no probaria nada
  // del upload.
  const firmaPng = await construirFirmaPng();
  const { bytes: pdfBytes } = await buildSignedContractPdf(
    {
      nombre: NOMBRE,
      cedula: CEDULA,
      direccion: "Direccion de prueba",
      oficina: "Oficina de prueba",
      inicio: "30 de septiembre de 2026",
      fin: "30 de octubre de 2026",
    },
    firmaPng,
    new Date()
  );

  const sello = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const base = `${BUCKET}/${recruitId}`;
  const firmaPath = await subir(BUCKET, `${base}/firma-${sello}.png`, toFile(firmaPng, "firma.png", "image/png"));
  objetos.push(firmaPath);
  ok("2. la firma PNG subio al bucket privado", true, firmaPath);

  const pdfPath = await subir(BUCKET, `${base}/contrato-${sello}.pdf`, toFile(pdfBytes, "contrato.pdf", "application/pdf"));
  objetos.push(pdfPath);
  ok("3. el PDF firmado subio al bucket privado", true, `${pdfBytes.length} bytes`);


  // --- 4. El RPC, con la cedula CORRECTA ----------------------------------
  const { data: res, error: errRpc } = await anon.rpc("sign_headmount_contract", {
    p_recruit_id: recruitId,
    p_id_number: CEDULA,
    p_signature_path: firmaPath,
    p_pdf_path: pdfPath,
    p_document_version: "comodato-headmount-v1",
    p_document_sha256: "verificacion-automatica",
    p_full_name: NOMBRE,
    p_email: "prueba-automatica@example.invalid",
    p_ip: null,
    p_agent: "verificacion-e2e",
  });
  if (errRpc) throw new Error(`sign_headmount_contract fallo: ${errRpc.message}`);
  const r = Array.isArray(res) ? res[0] : res;
  ok("4. el RPC acepto la firma con la cedula correcta", r?.ok === true, JSON.stringify(r));
  ok("   el candado quedo puesto", r?.locked === true, String(r?.locked));

  // --- 5. Y el rechazo: la firma de OTRO no se puede hacer -----------------
  const { data: resMal } = await anon.rpc("sign_headmount_contract", {
    p_recruit_id: recruitId,
    p_id_number: "V-11111111",
    p_signature_path: firmaPath,
    p_pdf_path: pdfPath,
    p_document_version: "comodato-headmount-v1",
    p_document_sha256: null,
    p_full_name: NOMBRE,
    p_email: "x@example.invalid",
    p_ip: null,
    p_agent: "verificacion-e2e",
  });
  const mal = Array.isArray(resMal) ? resMal[0] : resMal;
  ok("5. una cedula AJENA no puede firmar este contrato", mal?.ok === false && mal?.reason === "id_mismatch", JSON.stringify(mal));

  // --- 6. El panel podria leerlo ------------------------------------------
  // Aunque el candidato ya NO descarga el PDF, el panel tiene que poder abrirlo:
  // es el registro legal de la firma. Esta comprobacion existe para que quitarle
  // el PDF al candidato no termine quitandoselo al reclutador.
  const { data: enlace } = await admin.storage.from(BUCKET).createSignedUrl(pdfPath, 60);
  ok("6. el panel (service role) puede abrir el PDF con enlace temporal", Boolean(enlace?.signedUrl));
} catch (e) {
  fallos++;
  console.log(`FAIL  la prueba reviento: ${e.message}`);
} finally {
  // Limpieza. Borra el bucket primero (por si el recruit ya no existe), luego
  // el recruit, que en cascada se lleva su fila de contrato.
  if (objetos.length) {
    const { error } = await admin.storage.from(BUCKET).remove(objetos);
    console.log(error ? `  AVISO limpiando el bucket: ${error.message}` : `  limpieza: ${objetos.length} objeto(s) del bucket borrados`);
  }
  if (recruitId) {
    const { error } = await admin.from("recruits").delete().eq("id", recruitId);
    console.log(error ? `  AVISO limpiando el recruit: ${error.message}` : "  limpieza: recruit de prueba borrado (y su contrato, en cascada)");
  }
}

console.log(fallos === 0 ? "\nEND-TO-END OK: la firma funciona en produccion." : `\n${fallos} FAIL`);
if (fallos === 0) process.exit(0);
process.exit(1);


  const pdfPath = await subir(BUCKET, `${base}/contrato-${sello}.pdf`, toFile(pdfBytes, "contrato.pdf", "application/pdf"));
  objetos.push(pdfPath);
  ok("3. el PDF firmado subio al bucket privado", true, `${pdfBytes.length} bytes`);

