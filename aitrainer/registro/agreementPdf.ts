// ============================================================
// PDF del Acuerdo de Participación firmado
// ------------------------------------------------------------
// Mismo enfoque que `aitrainer/apply/contractPdf.ts`: se genera en el
// navegador con pdf-lib, la firma va incrustada y el archivo resultante es
// exactamente el que se sube a Storage. El bloque de firmas tiene dos
// columnas: la izquierda (El Colector) lleva la firma del candidato y la
// derecha (La Empresa / Director) queda con la linea vacia, porque la empresa
// firma en papel. Los datos de cada columna salen de `agreementSignatures()`,
// la misma fuente que usa la pantalla.
// ============================================================

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  AGREEMENT_VERSION,
  COMPANY,
  agreementSignatures,
  buildAgreement,
  type AgreementVars,
} from "./participationAgreement.ts";

const PAGE = { w: 612, h: 792 };
const MARGIN = 56;
const CONTENT_W = PAGE.w - MARGIN * 2;

const SIZE_BODY = 10.5;
const LINE_H = 14;
const GAP_P = 7;
const INDENT_LI = 22;

const ANCHO_FIRMA = 210;
const SEP_FIRMAS = 46;
const ALTO_CAJA_FIRMA = 74;
const PAD_CAJA = 8;
const AIRE_ANTES = 16;
const SALTO_ROL = 13;
const SALTO_NOMBRE = 13;
const SALTO_DOC = 13;
const SALTO_FECHA = 14;
const RESPIRO = 6;

const ALTO_BLOQUE_FIRMAS =
  AIRE_ANTES +
  PAD_CAJA +
  (ALTO_CAJA_FIRMA - PAD_CAJA) +
  SALTO_ROL +
  SALTO_NOMBRE +
  SALTO_DOC +
  SALTO_FECHA +
  RESPIRO;

export interface SignedAgreementPdf {
  bytes: Uint8Array;
  filename: string;
}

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

function pieDePagina(pdf: PDFDocument, fuente: PDFFont, firmadoEn: Date): void {
  const marca = `${AGREEMENT_VERSION} · firmado el ${firmadoEn.toISOString().slice(0, 10)}`;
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

async function bloqueDeFirmas(
  pdf: PDFDocument,
  pagina: PDFPage,
  fuente: PDFFont,
  negrita: PDFFont,
  vars: AgreementVars,
  firmaPng: Uint8Array,
  yCursor: number
): Promise<void> {
  const ancho = ANCHO_FIRMA;
  const sep = SEP_FIRMAS;

  const yFirma = yCursor - AIRE_ANTES - ALTO_CAJA_FIRMA;
  const yLinea = yFirma - 6;
  const yRol = yLinea - SALTO_ROL;
  const yNombre = yRol - SALTO_NOMBRE;
  const yDoc = yNombre - SALTO_DOC;
  const yFecha = yDoc - SALTO_FECHA;

  const xIzq = MARGIN + 4;
  const xDer = MARGIN + sep + ancho;

  const firmas = agreementSignatures(vars);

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

  // Firma del candidato en la columna izquierda ("Por El Colector").
  const img = await pdf.embedPng(firmaPng);
  const escala = Math.min(ancho / img.width, (ALTO_CAJA_FIRMA - PAD_CAJA) / img.height);
  const w = img.width * escala;
  const h = img.height * escala;
  pagina.drawImage(img, {
    x: xIzq + (ancho - w) / 2,
    y: yLinea + 4,
    width: w,
    height: h,
  });

  pagina.drawText(firmas.collector.role, {
    x: xIzq, y: yRol, size: 10, font: negrita, color: rgb(0.1, 0.1, 0.1),
  });
  pagina.drawText(firmas.company.role, {
    x: xDer, y: yRol, size: 10, font: negrita, color: rgb(0.1, 0.1, 0.1),
  });

  pagina.drawText(firmas.collector.name || "", {
    x: xIzq, y: yNombre, size: 10, font: fuente, color: rgb(0.25, 0.25, 0.25),
  });
  pagina.drawText(firmas.company.name, {
    x: xDer, y: yNombre, size: 10, font: fuente, color: rgb(0.25, 0.25, 0.25),
  });

  pagina.drawText(firmas.collector.details[0], {
    x: xIzq, y: yDoc, size: 9, font: fuente, color: rgb(0.3, 0.3, 0.3),
  });
  pagina.drawText(firmas.company.details[0], {
    x: xDer, y: yDoc, size: 9, font: fuente, color: rgb(0.3, 0.3, 0.3),
  });

  pagina.drawText(firmas.collector.details[1], {
    x: xIzq, y: yFecha, size: 9, font: fuente, color: rgb(0.35, 0.35, 0.35),
  });
  pagina.drawText(firmas.company.details[1], {
    x: xDer, y: yFecha, size: 9, font: fuente, color: rgb(0.35, 0.35, 0.35),
  });

  pagina.drawText(COMPANY, {
    x: xDer,
    y: yFecha - 12,
    size: 8.5,
    font: fuente,
    color: rgb(0.35, 0.35, 0.35),
  });
}

export async function buildSignedAgreementPdf(
  vars: AgreementVars,
  firmaPng: Uint8Array,
  firmadoEn: Date
): Promise<SignedAgreementPdf> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${AGREEMENT_VERSION} - ${vars.nombre || "sin nombre"}`);
  pdf.setProducer("ByP Solutions BPO");
  pdf.setCreationDate(firmadoEn);
  pdf.setModificationDate(firmadoEn);

  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  let pagina = pdf.addPage([PAGE.w, PAGE.h]);
  let y = PAGE.h - MARGIN;

  const paginaNueva = (): void => {
    pagina = pdf.addPage([PAGE.w, PAGE.h]);
    y = PAGE.h - MARGIN;
  };

  const PISO = MARGIN + 40;
  const bajar = (cuanto: number): void => {
    y -= cuanto;
    if (y < PISO) paginaNueva();
  };

  for (const bloque of buildAgreement(vars)) {
    if (bloque.kind === "gap") {
      bajar(10);
      continue;
    }

    if (bloque.kind === "h") {
      const size = bloque.text === "Firmas de Conformidad" ? 12.5 : 11.2;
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

    const sangria = bloque.kind === "li" ? INDENT_LI : 0;
    const lineas = wrap(bloque.text, fuente, SIZE_BODY, CONTENT_W - sangria);
    for (const linea of lineas) {
      y -= LINE_H;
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

  if (y - ALTO_BLOQUE_FIRMAS < PISO) paginaNueva();

  await bloqueDeFirmas(pdf, pagina, fuente, negrita, vars, firmaPng, y);

  pieDePagina(pdf, fuente, firmadoEn);

  const bytes = await pdf.save();
  const cedulaSlug = (vars.cedula || "sin-cedula").replace(/[^\w-]+/g, "-");

  return {
    bytes,
    filename: `acuerdo-participacion-${cedulaSlug}-${firmadoEn.toISOString().slice(0, 10)}.pdf`,
  };
}
