/**
 * Firma manuscrita del contrato de comodato y huella criptográfica del documento firmado.
 * El trazo se captura en el navegador; al enviar la solicitud se calcula SHA-256 del
 * contenido legal + la firma y se guarda esa huella (contrato_hash) junto con la fecha.
 */
import { contratoComodato, type Comodatario } from "./comodato-contract.ts";

/** Un trazo es una secuencia de puntos [x, y]. */
export type TrazoFirma = ReadonlyArray<readonly [number, number]>;

export function validarTrazosFirma(trazos: readonly TrazoFirma[]): boolean {
  let totalPuntos = 0;
  for (const trazo of trazos) {
    totalPuntos += trazo.length;
    if (trazo.length >= 30) return true;
  }
  return totalPuntos >= 30;
}

export function contratoConDatos(input: {
  nombre: string;
  nacionalidad: "V" | "E";
  numeroCedula: string;
  ciudad: string;
}): { comodatario: Comodatario; resumen: string } {
  const nombre = input.nombre.trim();
  const cedula = `${input.nacionalidad}-${input.numeroCedula}`;
  const domicilio = input.ciudad.trim();
  return {
    comodatario: { nombre, cedula, domicilio },
    resumen: `Contrato de comodato a nombre de ${nombre}, titular de la cédula ${cedula}, con domicilio en ${domicilio}.`,
  };
}

/** Texto legal íntegro que se firmó, usado para calcular la huella SHA-256. */
export function textoContratoFirmado(comodatario: Comodatario): string {
  return contratoComodato(comodatario)
    .map((bloque) => ("text" in bloque ? bloque.text : ""))
    .join("\n");
}

/** Huella del contrato firmado: sha256(texto legal + firma + fecha). */
export async function hashContratoFirmado(input: {
  comodatario: Comodatario;
  firmaDataUrl: string;
  fecha?: Date;
}): Promise<{ hash: string; firmadoAt: string }> {
  const firmadoAt = (input.fecha ?? new Date()).toISOString();
  const payload = JSON.stringify({
    contrato: textoContratoFirmado(input.comodatario),
    firma: input.firmaDataUrl,
    firmadoAt,
  });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { hash, firmadoAt };
}
