// Banco de pruebas del contrato de comodato (headmountContract.ts + contractPdf.ts).
//
// Por que existe:
//
//   El PDF del contrato se genera en el NAVEGADOR del candidato y es el unico
//   comprobante de que firmo. Si el generador tiene un error de maquetacion
//   (texto que se sale de la pagina, un encabezado partido, una firma que no
//   cabe), el archivo sale "valido" -un PDF es un PDF- pero es inservible, y
//   eso se descubre cuando ya se le entrego a alguien.
//
//   Asi que estas pruebas no comprueban que el codigo corra: comprueban que el
//   ARCHIVO resultante se puede abrir, que trae el texto del contrato, que trae
//   los datos del candidato y que trae la firma incrustada como imagen.
//
// Se valida con pdfjs-dist, que ya es dependencia del proyecto, en vez de
// "confiar en que pdf-lib no se rompio": el lector es otro y tiene que poder
// leerlo.
//
// Uso: node scripts/_test_contract_pdf.mjs
import zlib from "node:zlib";
import fs from "node:fs";
import {
  COMODANTE,
  CONTRACT_VERSION,
  buildContract,
  contractTextFor,
  fechaLarga,
  ventanaComodato,
} from "../aitrainer/apply/headmountContract.ts";
import { buildSignedContractPdf } from "../aitrainer/apply/contractPdf.ts";

let fallos = 0;
const ok = (nombre, cond, extra = "") => {
  if (!cond) fallos++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nombre}${extra ? " :: " + extra : ""}`);
};

// ============================================================
// 1. Un PNG de mentira, para la firma
// ------------------------------------------------------------
// El generador hace `embedPng`, asi que la prueba necesita un PNG de verdad.
// Se construye aqui a mano (IHDR + IDAT + IEND) en vez de traer una imagen de
// ejemplo: asi el test no depende de ningun archivo binario del repo, y si
// `embedPng` dejara de aceptar PNGs validos, esta prueba falla en el sitio
// correcto.
// ============================================================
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

/** PNG RGB de `ancho` x `alto`; `pinta(x, y)` devuelve [r, g, b]. */
function png(ancho, alto, pinta) {
  const filas = [];
  for (let y = 0; y < alto; y++) {
    const fila = Buffer.alloc(1 + ancho * 3);
    fila[0] = 0; // filtro "None"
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
  ihdr[8] = 8;  // profundidad de bits
  ihdr[9] = 2;  // colorType: RGB
  ihdr[10] = 0; // compresion
  ihdr[11] = 0; // filtro
  ihdr[12] = 0; // sin entrelazado
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(filas))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Una "firma": un trazo curvo sobre fondo blanco. */
function firmaPng(ancho = 600, alto = 200) {
  return png(ancho, alto, (x, y) => {
    const t = x / ancho;
    // Onda amortiguada, mas o menos una rubrica.
    const yCurva = alto / 2 + Math.sin(t * Math.PI * 2.2) * (alto * 0.28) * (1 - t * 0.45);
    const trazo = Math.abs(y - yCurva) < 4;
    const borde = x < 6 || x > ancho - 6 || y < 6 || y > alto - 6;
    if (borde) return [235, 235, 235];
    return trazo ? [12, 12, 30] : [255, 255, 255];
  });
}

// ============================================================
// 2. El texto del contrato
// ============================================================
const VARS = {
  nombre: "Maria Rodriguez Perez",
  cedula: "V-30995611",
  direccion: "Calle 12 con avenida 3, Chacao",
  oficina: "ZOOM CATIA",
  inicio: "29 de septiembre de 2026",
  fin: "29 de octubre de 2026",
};

const bloques = buildContract(VARS);
ok("el contrato tiene bloques", bloques.length > 20, `${bloques.length} bloques`);
ok(
  "empieza por el titulo",
  bloques[0].kind === "h" && bloques[0].text === "CONTRATO DE COMODATO DE BIENES MUEBLES"
);
ok(
  "declara las dos mitades (COMODANTE y COMODATARIO)",
  JSON.stringify(bloques).includes(COMODANTE) &&
    JSON.stringify(bloques).includes("EL COMODATARIO")
);

// Las nueve clausulas del texto original. Si alguien agrega o renombra una,
// esta lista hay que actualizarla a proposito, que es justo el punto: un
// cambio de redaccion no puede colarse sin que se note en el diff.
const CLAUSULAS = [
  "PRIMERA. Objeto.",
  "SEGUNDA. Uso exclusivo.",
  "TERCERA. Duración.",
  "CUARTA. Obligaciones de EL COMODATARIO.",
  "QUINTA. Responsabilidad.",
  "SEXTA. Restitución.",
  "SÉPTIMA. Terminación.",
  "OCTAVA. Jurisdicción y domicilio.",
  "NOVENA. Disposiciones generales.",
];
const titulos = bloques.filter((b) => b.kind === "h").map((b) => b.text);
const faltantes = CLAUSULAS.filter((c) => !titulos.includes(c));
ok("estan las nueve clausulas, con el nombre exacto", faltantes.length === 0, faltantes.join(" | "));

// Los cuatro incisos de la clausula CUARTA (a, b, c, d) y los cuatro de la
// SEPTIMA: ocho en total.
const incisos = bloques.filter((b) => b.kind === "li").map((b) => b.text);
ok("estan los ocho incisos con letra", incisos.length === 8, `${incisos.length} incisos`);

// El texto con los datos del candidato.
const texto = contractTextFor(VARS);
ok("el texto trae el nombre del candidato", texto.includes(VARS.nombre));
ok("el texto trae la cedula", texto.includes(VARS.cedula));
ok("el texto trae la direccion", texto.includes(VARS.direccion));
ok("el texto trae las dos fechas de la clausula TERCERA",
  texto.includes(VARS.inicio) && texto.includes(VARS.fin));
ok("el texto menciona las 100 horas", texto.includes("100 horas"));
ok("el texto cita el Codigo Civil", texto.includes("1.724"));

// Los huecos vacios se muestran como linea, nunca como la palabra "pendiente".
const vacio = contractTextFor({ ...VARS, nombre: "", cedula: "", direccion: "" });
ok("sin datos, el nombre queda en linea de puntos", vacio.includes("____________________________"));
ok("sin datos, no aparece 'pendiente'", !/pendiente/i.test(vacio));

// La ventana de 1 mes: por calendario, no por 30 dias.
const v1 = ventanaComodato(new Date(2026, 8, 29));
ok("la ventana arranca hoy", v1.inicio === "29 de septiembre de 2026", v1.inicio);
ok("la ventana dura un mes", v1.fin === "29 de octubre de 2026", v1.fin);
const v2 = ventanaComodato(new Date(2026, 0, 31));
ok("un mes de 31 dias salta de mes", v2.fin === "28 de febrero de 2026", v2.fin);
const v3 = ventanaComodato(new Date(2028, 0, 31));
ok("en un ano bisiesto cae el 29 de febrero", v3.fin === "29 de febrero de 2028", v3.fin);
const v4 = ventanaComodato(new Date(2026, 2, 31));
ok("marzo (31 dias) recorta a abril", v4.fin === "30 de abril de 2026", v4.fin);
const v5 = ventanaComodato(new Date(2026, 11, 15));
ok("diciembre cruza el ano", v5.fin === "15 de enero de 2027", v5.fin);
ok("fechaLarga escribe el mes en espanol", fechaLarga(new Date(2026, 4, 3)) === "3 de mayo de 2026");

// ============================================================
// 3. El PDF que se descarga
// ============================================================
const firmadoEn = new Date("2026-09-29T15:04:05.000Z");
const { bytes, filename } = await buildSignedContractPdf(
  VARS,
  new Uint8Array(firmaPng()),
  firmadoEn
);

const raw = Buffer.from(bytes);
ok("lo que sale es un PDF", raw.subarray(0, 5).toString("ascii") === "%PDF-");
ok("el PDF esta cerrado", raw.subarray(-2048).toString("latin1").includes("%%EOF"));
ok("no esta vacio", raw.length > 2000, `${raw.length} bytes`);
ok("el nombre lleva la cedula y la fecha",
  /^contrato-comodato-V-30995611-2026-09-29\.pdf$/.test(filename), filename);

// --- Se abre con OTRO lector (pdfjs-dist), que es la prueba de verdad.
// No se pasa `standardFontDataUrl`: pdf-lib no incrusta las fuentes base (el
// lector ya las tiene), y en Node no se pueden leer por `fetch`, asi que solo
// serviria para cambiar un aviso de consola por otro. El texto sale igual.
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const doc = await pdfjs.getDocument({ data: new Uint8Array(raw) }).promise;
ok("pdfjs lo abre sin quejarse", doc.numPages >= 1, `${doc.numPages} paginas`);

let extraido = "";
const paginas = [];
for (let i = 1; i <= doc.numPages; i++) {
  const pag = await doc.getPage(i);
  paginas.push(pag);
  const contenido = await pag.getTextContent();
  extraido += contenido.items.map((it) => it.str).join(" ") + "\n";
}

ok("el PDF trae el titulo del contrato", extraido.includes("CONTRATO DE COMODATO DE BIENES MUEBLES"));
ok("el PDF trae el nombre del candidato", extraido.includes("Maria Rodriguez Perez"));
ok("el PDF trae la cedula del candidato", extraido.includes("V-30995611"));
for (const clausula of CLAUSULAS) {
  ok(`el PDF trae "${clausula}"`, extraido.includes(clausula));
}
ok("el PDF trae las dos lineas de firma",
  extraido.includes("EL COMODANTE") && extraido.includes("EL COMODATARIO"));
ok("el PDF trae la fecha de firma", /Caracas,/.test(extraido));
ok("el PDF trae la version del documento", extraido.includes(CONTRACT_VERSION));
ok("el PDF numera sus paginas", /\d \/ \d/.test(extraido));

// --- La firma tiene que estar INCRUSTADA como imagen, no dibujada a mano.
let imagenes = 0;
for (const pag of paginas) {
  const ops = await pag.getOperatorList();
  for (const fn of ops.fnArray) if (fn === pdfjs.OPS.paintImageXObject) imagenes++;
}
ok("la firma esta incrustada como imagen", imagenes >= 1, `${imagenes} imagenes`);

// --- Ningun texto puede salirse de la pagina (el fallo clasico del layout).
const ANCHO_PAGINA = 612;
let desbordes = 0;
for (const pag of paginas) {
  const contenido = await pag.getTextContent();
  for (const item of contenido.items) {
    const x = item.transform[4];
    const ancho = item.width || 0;
    if (x < -0.5 || x + ancho > ANCHO_PAGINA + 0.5) {
      desbordes++;
      console.log(`      desborde: x=${x.toFixed(1)} ancho=${ancho.toFixed(1)} "${item.str.slice(0, 40)}"`);
    }
  }
}
ok("ningun texto se sale del ancho de la pagina", desbordes === 0, `${desbordes} desbordes`);

// --- Y tampoco puede perderse por debajo del pie.
let debajo = 0;
for (const pag of paginas) {
  const contenido = await pag.getTextContent();
  for (const item of contenido.items) {
    const y = item.transform[5];
    if (y < 20) {
      debajo++;
      console.log(`      bajo el margen: y=${y.toFixed(1)} "${item.str.slice(0, 40)}"`);
    }
  }
}
ok("ningun texto cae bajo el margen inferior", debajo === 0, `${debajo} textos`);

// --- Se deja el archivo en disco para poder abrirlo a ojo una vez.
const salida = new URL("../.tmp-contrato-prueba.pdf", import.meta.url);
fs.writeFileSync(salida, raw);
console.log(`\nPDF de prueba escrito en ${salida.pathname} (${raw.length} bytes)`);

console.log(fallos === 0 ? "\nTODO OK" : `\n${fallos} FALLOS`);
process.exit(fallos === 0 ? 0 : 1);

