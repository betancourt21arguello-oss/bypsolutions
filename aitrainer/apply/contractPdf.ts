// ============================================================
// El PDF firmado del contrato de comodato
// ------------------------------------------------------------
// POR QUE SE GENERA EN EL NAVEGADOR Y NO EN UN SERVIDOR
//
// Tres razones, y las tres importan:
//
//   1. El candidato lo descarga en el momento en que firma. Si el PDF lo
//      generase nuestro servidor, habria que subir la firma, esperar la
//      respuesta y recien ahi descargarlo: un paso mas, con un paso mas donde
//      la red se puede caer y el candidato se queda sin su copia.
//   2. No hay nada que instalar ni que pagar. `pdf-lib` va dentro del bundle
//      que ya se sirve, asi que el unico costo es tamano de descarga.
//   3. El PDF que se guarda y el PDF que se descarga son el MISMO objeto de
//      bytes, no dos generaciones parecidas. El reclutador abre el archivo del
//      panel y ve exactamente lo que firmo el candidato, included la firma.
//
// QUE SE GUARDA
//
// El PDF (con la firma embebida) y la firma suelta (PNG) van a Supabase
// Storage. Se guardan los DOS porque sirven para cosas distintas: el PDF es
// lo que se archiva y lo que se reimprime; el PNG es lo que se muestra rapido
// en el panel del reclutador, sin descargar un archivo para ver si firmo.
//
// TIPOGRAFIA
//
// Solo se usan las fuentes base del PDF (Helvetica). No hace falta incrustar
// ninguna: el lector ya las tiene, y eso mantiene el archivo pequeno y el
// texto seleccionable, que es lo que hace util un PDF de contrato.
// ============================================================

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
// La extension va escrita a proposito. Los imports del resto de `aitrainer/apply`
// no la llevan porque solo los resuelve Vite; este modulo lo ejecuta tambien
// `scripts/_test_contract_pdf.mjs` con Node, que quita los tipos pero NO anade
// ".ts" a los imports relativos. `tsconfig.check.json` tiene
// `allowImportingTsExtensions` justamente para que este archivo sea valido en
// los dos sitios.
import {
  COMODANTE,
  CONTRACT_VERSION,
  buildContract,
  type ContractVars,
} from "./headmountContract.ts";

/** Carta a 72 dpi, en puntos. Es lo que espera un documento firmado en Venezuela. */
const PAGE = { w: 612, h: 792 };
const MARGIN = 56;
const CONTENT_W = PAGE.w - MARGIN * 2;

/** Cuerpo del texto. 11 pt es lo que se lee comodo en una hoja. */
const SIZE_BODY = 11;
const LINE_H = 15;

/** Interlineado entre parrafos y entre clausulas. */
const GAP_P = 7;

/** Sangria de los incisos a), b), c)... */
const INDENT_LI = 22;

export interface SignedContractPdf {
  /** Los bytes del PDF. Es lo que se descarga y lo que se sube a Storage. */
  bytes: Uint8Array;
  /** Nombre sugerido para el archivo. */
  filename: string;
}

/**
 * Parte un texto en lineas que caben en `maxWidth`.
 *
 * pdf-lib no parte lineas solo: `drawText` escribe lo que le des y se sale de
 * la pagina. El corte hay que hacerlo aqui, y se hace por palabras para no
 * partir ninguna a la mitad (una palabra partida en un contrato es ruido
 * visual que luego parece un error de impresion).
 */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const palabras = text.split(/\s+/).filter(Boolean);
  if (!palabras.length) return [];

  const lineas: string[] = [];
  let actual = "";

  for (const palabra of palabras) {
    const candidato = actual ? `${actual} ${palabra}` : palabra;
    if (font.widthOfTextAtSize(candidato, size) <= maxWidth) {
      actual = candidato;
      continue;
    }
    if (actual) lineas.push(actual);
    actual = palabra;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

/**
 * Escribe el pie de pagina en todas las hojas.
 *
 * Lleva la version del documento porque es lo que permite, dentro de seis
 * meses, saber que texto firmo cada persona. Sin eso, un PDF suelto no dice
 * si es la redaccion vigente o una copia vieja con el mismo nombre.
 */
function pieDePagina(
  pdf: PDFDocument,
  fuente: PDFFont,
  firmadoEn: Date
): void {
  const marca = `${CONTRACT_VERSION} · firmado el ${firmadoEn.toISOString().slice(0, 10)}`;
  const paginas = pdf.getPages();
  paginas.forEach((pagina, i) => {
    pagina.drawText(`${i + 1} / ${paginas.length}`, {
      x: PAGE.w - MARGIN - fuente.widthOfTextAtSize(`${i + 1} / ${paginas.length}`, 9),
      y: MARGIN - 22,
      size: 9,
      font: fuente,
      color: rgb(0.45, 0.45, 0.45),
    });
    pagina.drawText(marca, {
      x: MARGIN,
      y: MARGIN - 22,
      size: 9,
      font: fuente,
      color: rgb(0.45, 0.45, 0.45),
    });
  });
}

/**
 * Escribe el bloque de firmas al final del documento.
 *
 * Va aparte del recorrido de bloques porque necesita la firma (un recurso de
 * imagen, no texto) y porque su layout es de dos columnas, no una linea por
 * bloque. Se saca a su propia funcion para que el recorrido del texto se lea
 * de un tirón.
 *
 * `firmadoEn` se imprime bajo la firma del COMODATARIO: es la evidencia de
 * CUANDO se firmo, que junto con la imagen es lo que hace que un contrato
 * firmado tenga valor. Sin fecha, la firma es solo un dibujo.
 */
async function bloqueDeFirmas(
  pdf: PDFDocument,
  pagina: PDFPage,
  fuente: PDFFont,
  negrita: PDFFont,
  vars: ContractVars,
  firmaPng: Uint8Array,
  firmadoEn: Date
): Promise<void> {
  const ancho = 210;
  const altoFirma = 74;
  const sep = 46;
  const yFirma = pagina.getHeight() - MARGIN - altoFirma - 46;
  const yLinea = yFirma - 6;
  const yRol = yLinea - 13;
  const yNombre = yRol - 13;

  const xIzq = MARGIN + 4;
  const xDer = MARGIN + sep + ancho;

  // Las dos lineas de firma se dibujan siempre, aunque solo la derecha se
  // firme: el COMODANTE firma en el papel, no en esta pantalla.
  pagina.drawLine({
    start: { x: xIzq, y: yLinea },
    end: { x: xIzq + ancho, y: yLinea },
    thickness: 0.8,
    color: rgb(0.2, 0.2, 0.2),
  });
  pagina.drawLine({
    start: { x: xDer, y: yLinea },
    end: { x: xDer + ancho, y: yLinea },
    thickness: 0.8,
    color: rgb(0.2, 0.2, 0.2),
  });

  // La firma, encima de la linea de la derecha.
  const img = await pdf.embedPng(firmaPng);
  const escala = Math.min(ancho / img.width, (altoFirma - 8) / img.height);
  const w = img.width * escala;
  const h = img.height * escala;
  pagina.drawImage(img, {
    x: xDer + (ancho - w) / 2,
    y: yLinea + 4,
    width: w,
    height: h,
  });

  pagina.drawText("EL COMODANTE", {
    x: xIzq, y: yRol, size: 10, font: negrita, color: rgb(0.1, 0.1, 0.1),
  });
  pagina.drawText("EL COMODATARIO", {
    x: xDer, y: yRol, size: 10, font: negrita, color: rgb(0.1, 0.1, 0.1),
  });

  // El COMODANTE es siempre el mismo; el del firmante viene del formulario.
  pagina.drawText(COMODANTE, {
    x: xIzq, y: yNombre, size: 10, font: fuente, color: rgb(0.25, 0.25, 0.25),
  });
  pagina.drawText(vars.nombre || "", {
    x: xDer, y: yNombre, size: 10, font: fuente, color: rgb(0.25, 0.25, 0.25),
  });

  pagina.drawText(`Caracas, ${firmadoEn.toLocaleDateString("es-VE")}`, {
    x: xDer, y: yNombre - 14, size: 9, font: fuente, color: rgb(0.35, 0.35, 0.35),
  });
}

/**
 * Construye el PDF del contrato ya firmado.
 *
 * @param vars      los datos del candidato (nombre, cedula, fechas...).
 * @param firmaPng  la firma en PNG, tal y como salio del canvas.
 * @param firmadoEn momento de la firma. Se pasa explicito (y no `new Date()`
 *                  adentro) para que el PDF y lo que se guarda en la base
 *                  sean del MISMO instante y no de dos `Date` separados por
 *                  un segundo.
 */
export async function buildSignedContractPdf(
  vars: ContractVars,
  firmaPng: Uint8Array,
  firmadoEn: Date
): Promise<SignedContractPdf> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${CONTRACT_VERSION} - ${vars.nombre || "sin nombre"}`);
  pdf.setProducer("ByP Solutions BPO");
  pdf.setCreationDate(firmadoEn);
  pdf.setModificationDate(firmadoEn);

  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  let pagina = pdf.addPage([PAGE.w, PAGE.h]);
  let y = PAGE.h - MARGIN;

  /** Baja `y`. Si se sale por abajo, crea otra pagina y vuelve arriba. */
  const paginaNueva = (): void => {
    pagina = pdf.addPage([PAGE.w, PAGE.h]);
    y = PAGE.h - MARGIN;
  };

  /** Margen inferior reservado: el pie de pagina ocupa los ultimos 40 pt. */
  const PISO = MARGIN + 40;
  const bajar = (cuanto: number): void => {
    y -= cuanto;
    if (y < PISO) paginaNueva();
  };

  for (const bloque of buildContract(vars)) {
    if (bloque.kind === "gap") {
      bajar(10);
      continue;
    }

    if (bloque.kind === "h") {
      // Los titulos no se parten a mitad de linea: se dibujan enteros y, si
      // no caben, saltan de pagina. Un encabezado partido queda suelto arriba
      // de la hoja siguiente y rompe la lectura de la clausula.
      const size = bloque.text === "CLÁUSULAS" ? 13 : 11.5;
      const ancho = negrita.widthOfTextAtSize(bloque.text, size);
      if (ancho > CONTENT_W || y - LINE_H < PISO) paginaNueva();
      y -= LINE_H + 2;
      pagina.drawText(bloque.text, {
        x: MARGIN,
        y,
        size,
        font: negrita,
        color: rgb(0.05, 0.05, 0.05),
      });
      y -= 3;
      continue;
    }

    // `p` y `li` se parten en lineas y se dibujan una a una.
    const sangria = bloque.kind === "li" ? INDENT_LI : 0;
    const lineas = wrap(bloque.text, fuente, SIZE_BODY, CONTENT_W - sangria);
    for (const linea of lineas) {
      y -= LINE_H;
      // Una linea que no cabe empuja la pagina antes de dibujarse, para que
      // nunca se escriba encima del pie.
      if (y < PISO) paginaNueva();
      pagina.drawText(linea, {
        x: MARGIN + sangria,
        y,
        size: SIZE_BODY,
        font: fuente,
        color: rgb(0.13, 0.13, 0.13),
      });
    }
    y -= bloque.kind === "li" ? 3 : GAP_P;
  }

  // Bloque de firmas: hoja nueva si no cabe entero, porque una firma partida
  // entre dos paginas es un problema, no un detalle de maquetacion.
  if (y - 190 < PISO) paginaNueva();
  else y -= 24;

  await bloqueDeFirmas(pdf, pagina, fuente, negrita, vars, firmaPng, firmadoEn);

  pieDePagina(pdf, fuente, firmadoEn);

  const bytes = await pdf.save();

  const cedulaSlug = (vars.cedula || "sin-cedula").replace(/[^\w-]+/g, "-");
  return {
    bytes,
    filename: `contrato-comodato-${cedulaSlug}-${firmadoEn.toISOString().slice(0, 10)}.pdf`,
  };
}

/**
 * Descarga un Blob en el navegador.
 *
 * Se usa un `<a download>` con una URL de objeto y NO `window.open`: en iOS,
 * `window.open` de un blob abre una pestana nueva que el usuario tiene que
 * cerrar a mano, y en varios Android abre la vista previa sin descargarla. Con
 * `download` el archivo cae en Descargas, que es lo que se pide.
 */
export function descargarPdf(bytes: Uint8Array, filename: string): void {
  // `bytes` viene de pdf-lib y puede estar sobre un buffer grande; se copia
  // a uno limpio del tamaño exacto que espera `Blob`.
  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Se revoca despues de un tick: si se revoca de inmediato, en algunos
  // navegadores la descarga ya habia empezado y se cancela.
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
