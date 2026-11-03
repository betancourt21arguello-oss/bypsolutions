// Banco de pruebas del Acuerdo de Participación firmado.
//
// Uso: node scripts/_test_agreement_pdf.mjs
//
// Comprueba dos cosas distintas:
//   1. que el TEXTO armado sea el del cliente (titulo, clausulas y firmas), con
//      los datos del candidato en su sitio;
//   2. que el PDF resultante se abra con OTRO lector (pdfjs-dist) y traiga ese
//      texto y la firma incrustada como imagen.
import zlib from "node:zlib";
import fs from "node:fs";
import {
  AGREEMENT_TITLE,
  AGREEMENT_VERSION,
  COMPANY_SIGNER,
  agreementSignatures,
  agreementTextFor,
  buildAgreement,
} from "../aitrainer/registro/participationAgreement.ts";
import { buildSignedAgreementPdf } from "../aitrainer/registro/agreementPdf.ts";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

// --- PNG de mentira (IHDR + IDAT + IEND), igual que en el test del contrato.
function crc32(buf) {
  let c;
  const tabla = [];
  for (let n = 0; n < 256; n++) {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabla[n] = c >>> 0;
  }
  let crc = 0xffffffff;
  for (const b of buf) crc = tabla[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(tipo, datos) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length, 0);
  const cuerpo = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(cuerpo), 0);
  return Buffer.concat([largo, cuerpo, crc]);
}
function png(ancho, alto, pinta) {
  const filas = [];
  for (let y = 0; y < alto; y++) {
    const fila = Buffer.alloc(1 + ancho * 3);
    fila[0] = 0;
    for (let x = 0; x < ancho; x++) {
      const [r, g, b] = pinta(x, y);
      fila[1 + x * 3] = r;
      fila[2 + x * 3] = g;
      fila[3 + x * 3] = b;
    }
    filas.push(fila);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(ancho, 0);
  ihdr.writeUInt32BE(alto, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(filas))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
function firmaPng(ancho = 600, alto = 200) {
  return png(ancho, alto, (x, y) => {
    const t = x / ancho;
    const yCurva = alto / 2 + Math.sin(t * Math.PI * 2.2) * (alto * 0.28) * (1 - t * 0.45);
    const trazo = Math.abs(y - yCurva) < 4;
    return trazo ? [12, 12, 30] : [255, 255, 255];
  });
}

const VARS = {
  nombre: "Maria Rodriguez Perez",
  cedula: "V-30995611",
  email: "maria.rodriguez@example.com",
  fecha: "3 de noviembre de 2026",
};

// ============================================================
// 1. Texto
// ============================================================
const bloques = buildAgreement(VARS);
const texto = agreementTextFor(VARS);
const firmas = agreementSignatures(VARS);
const textoFirmas = [
  firmas.collector.role,
  firmas.collector.name,
  ...firmas.collector.details,
  firmas.company.role,
  firmas.company.name,
  ...firmas.company.details,
].join("\n");

ok("empieza por el titulo del acuerdo", bloques[0].kind === "h" && bloques[0].text === AGREEMENT_TITLE);
ok("trae las seis clausulas", ["1. Objeto", "2. Propiedad", "3. Restricciones", "4. Confidencialidad", "5. Uso de Cuenta", "6. No Elusión"].every((c) => texto.includes(c)));
ok("trae el nombre del candidato", texto.includes(VARS.nombre));
ok("declara la mayoria de edad del colector", /mayor de dieciocho \(18\) años/.test(texto));
ok("trae la cedula", textoFirmas.includes(VARS.cedula));
ok("trae el correo personal", texto.includes(VARS.email));
ok("no deja el placeholder 'Person'", !texto.includes("Person"));
ok("no deja la fecha de relleno 'Date'", !texto.includes("Fecha: Date") && !textoFirmas.includes("Date"));
ok("el colector va en su columna", firmas.collector.role === "El Colector" && firmas.collector.name === VARS.nombre);
ok("la empresa va en su columna", firmas.company.role === "La Empresa / Director" && firmas.company.name === COMPANY_SIGNER);
ok("trae el firmante de la empresa", textoFirmas.includes(COMPANY_SIGNER));
ok("trae el cargo Director", textoFirmas.includes("Cargo: Director"));
ok("trae la version del documento", AGREEMENT_VERSION === "acuerdo-participacion-v2");

// ============================================================
// 2. PDF
// ============================================================
const firmadoEn = new Date("2026-11-03T15:04:05.000Z");
const { bytes, filename } = await buildSignedAgreementPdf(
  VARS,
  new Uint8Array(firmaPng()),
  firmadoEn
);

const raw = Buffer.from(bytes);
ok("lo que sale es un PDF", raw.subarray(0, 5).toString("ascii") === "%PDF-");
ok("el PDF esta cerrado", raw.subarray(-2048).toString("latin1").includes("%%EOF"));
ok("no esta vacio", raw.length > 2000, `${raw.length} bytes`);
ok("el nombre lleva la cedula y la fecha", /^acuerdo-participacion-V-30995611-2026-11-03\.pdf$/.test(filename), filename);

const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const doc = await pdfjs.getDocument({ data: new Uint8Array(raw) }).promise;
ok("pdfjs lo abre", doc.numPages >= 1, `${doc.numPages} paginas`);

let extraido = "";
const paginas = [];
for (let i = 1; i <= doc.numPages; i++) {
  const pag = await doc.getPage(i);
  paginas.push(pag);
  const contenido = await pag.getTextContent();
  extraido += contenido.items.map((it) => it.str).join(" ") + "\n";
}

ok("el PDF trae el titulo", extraido.includes("ACUERDO DE PARTICIPACIÓN"));
ok("el PDF trae NO ELUSIÓN", extraido.includes("NO ELUSIÓN"));
ok("el PDF trae el nombre", extraido.includes(VARS.nombre));
ok("el PDF trae la cedula", extraido.includes(VARS.cedula));
ok("el PDF trae el correo", extraido.includes(VARS.email));
ok("el PDF trae al firmante de la empresa", extraido.includes(COMPANY_SIGNER));
ok("el PDF trae la version", extraido.includes(AGREEMENT_VERSION));
ok("el PDF rotula las dos columnas de firma", extraido.includes("El Colector") && extraido.includes("La Empresa / Director"));
ok("el PDF no deja 'Fecha: Date'", !extraido.includes("Date"));

let imagenes = 0;
for (const pag of paginas) {
  const ops = await pag.getOperatorList();
  for (const fn of ops.fnArray) if (fn === pdfjs.OPS.paintImageXObject) imagenes++;
}
ok("la firma esta incrustada como imagen", imagenes >= 1, `${imagenes} imagenes`);

let desbordes = 0;
for (const pag of paginas) {
  const contenido = await pag.getTextContent();
  for (const item of contenido.items) {
    const x = item.transform[4];
    const ancho = item.width || 0;
    if (x < -0.5 || x + ancho > 612.5) desbordes++;
  }
}
ok("ningun texto se sale de la pagina", desbordes === 0, `${desbordes} desbordes`);

const salida = new URL("../.tmp-acuerdo-prueba.pdf", import.meta.url);
fs.writeFileSync(salida, raw);
console.log(`\nPDF de prueba escrito en ${salida.pathname} (${raw.length} bytes)`);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);
