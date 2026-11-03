// ============================================================
// Acuerdo de Participación, Cesión de Derechos, Confidencialidad y No Elusión
// ------------------------------------------------------------
// Misma estructura de bloques que `aitrainer/apply/headmountContract.ts` para
// que la pantalla (`SignatureStep`) y el PDF (`agreementPdf`) recorran la misma
// lista y no puedan mostrar textos distintos.
//
// El texto es LITERAL al entregado por el cliente. Solo se rellenan los datos
// del candidato: nombre (donde dice "Person"), correo y documento.
//
// El bloque de firmas NO va dentro de los bloques de texto: se expone en
// `agreementSignatures()` para que la pantalla y el PDF dibujen las dos
// columnas (colector / empresa) sin mezclar nombres ni dejar "Fecha: Date".
// ============================================================

import type { ContractBlock } from "../apply/headmountContract";

export const AGREEMENT_VERSION = "acuerdo-participacion-v2";

export const AGREEMENT_TITLE =
  "ACUERDO DE PARTICIPACIÓN, CESIÓN DE DERECHOS, CONFIDENCIALIDAD Y NO ELUSIÓN";

export const COMPANY = "ByP Solutions BPO / Reporting Pal, S.A.";
export const COMPANY_SIGNER = "Raúl Eduardo Betancourt Argüello";
export const COMPANY_SIGNER_ROLE = "Director";

const LINEA = "___________________________________________________";
const LINEA_CORTA = "________________________________________";
const LINEA_DOC = "_________________________________________";

export interface AgreementVars {
  nombre: string;
  cedula: string;
  email: string;
  fecha: string;
}

function oLinea(valor: string, linea: string = LINEA): string {
  return valor.trim() ? valor.trim() : linea;
}

export function buildAgreement(v: AgreementVars): ContractBlock[] {
  return [
    { kind: "h", text: AGREEMENT_TITLE },
    { kind: "gap" },
    { kind: "p", text: "Entre:" },
    {
      kind: "p",
      text:
        `Por una parte, ${COMPANY} (en adelante, "La Empresa"), y por la otra parte, ` +
        `${oLinea(v.nombre, "Person")} (en adelante, "El Colector"), titular del correo ` +
        `electrónico personal exacto a utilizar en la aplicación: ` +
        `${oLinea(v.email, LINEA_CORTA)}, acuerdan los siguientes términos de participación:`,
    },
    { kind: "gap" },

    { kind: "h", text: "1. Objeto, Consentimiento y Uso de Datos" },
    {
      kind: "p",
      text:
        `El Colector acepta participar de forma voluntaria en el proyecto de recopilación de ` +
        `video egocéntrico para el entrenamiento de inteligencia artificial. El Colector otorga ` +
        `su consentimiento expreso, previo e informado para que su nombre, país, correo ` +
        `electrónico personal, datos de cuenta, información del dispositivo y todos los videos ` +
        `grabados sean compartidos con Train Them AI LLC ("TTAI"), el Cliente final del proyecto ` +
        `y el proveedor de la aplicación móvil de grabación.`,
    },
    {
      kind: "p",
      text:
        `El Colector declara y garantiza, bajo su responsabilidad, ser mayor de dieciocho (18) ` +
        `años de edad y contar con plena capacidad legal para aceptar y cumplir el presente acuerdo.`,
    },

    { kind: "h", text: "2. Propiedad de los Datos y Cesión de Derechos a TTAI" },
    {
      kind: "p",
      text:
        `Todo derecho, título e interés sobre el material grabado (videos, audio, imágenes y ` +
        `metadatos) pertenecerá de manera exclusiva a TTAI o a su Cliente designado. El Colector ` +
        `cede irrevocablemente a TTAI, o a quien este designe, todos los derechos de propiedad ` +
        `intelectual, derechos de autor y derechos conexos sobre el material para su uso, ` +
        `reproducción, modificación, comercialización y entrenamiento de modelos en todo el ` +
        `mundo. El Colector no conserva ninguna licencia ni derecho de uso sobre el material ` +
        `grabado.`,
    },

    { kind: "h", text: "3. Restricciones y Reglas de Grabación" },
    {
      kind: "p",
      text:
        `El Colector se compromete a seguir estrictamente las instrucciones de configuración ` +
        `(teléfono en la frente, lente ultra gran angular, clips de 1 a 30 minutos sin ` +
        `interrupciones y a ritmo normal). Adicionalmente, el Colector acepta que tiene ` +
        `terminantemente prohibido grabar:`,
    },
    {
      kind: "li",
      text: `A cualquier persona que no haya otorgado su permiso o consentimiento para ser grabada.`,
    },
    {
      kind: "li",
      text:
        `En lugares privados, domicilios residenciales ajenos sin ser un trabajo pagado, o ` +
        `ubicaciones donde la grabación esté restringida.`,
    },
    {
      kind: "li",
      text:
        `Cualquier documento sensible, pantallas, información médica, financiera, personal, de ` +
        `pago o contraseñas.`,
    },
    { kind: "li", text: `A niños o menores de edad bajo cualquier circunstancia.` },
    {
      kind: "li",
      text:
        `Haciendo uso de redes VPN, simuladores de ubicación, o desde países no autorizados.`,
    },

    { kind: "h", text: "4. Confidencialidad" },
    {
      kind: "p",
      text:
        `Toda la información relacionada con el proyecto es estrictamente confidencial. Esto ` +
        `incluye, de manera enunciativa mas no limitativa: el nombre de la organización que ` +
        `aparece en la aplicación, los códigos de organización utilizados para ingresar y la ` +
        `identidad del Cliente de TTAI. El Colector se compromete a no compartir, publicar, ni ` +
        `confirmar esta información con ninguna persona ajena al equipo autorizado.`,
    },

    { kind: "h", text: "5. Uso de Cuenta y Dispositivo Único" },
    {
      kind: "p",
      text:
        `El Colector utilizará exclusivamente un (1) correo personal para registrarse y accederá ` +
        `con una (1) única cuenta intransferible. Queda prohibido utilizar correos de empresa, ` +
        `crear cuentas duplicadas, borrar una cuenta para abrir otra nueva, o compartir ` +
        `dispositivos móviles y cuentas con otras personas, incluso dentro del mismo hogar.`,
    },

    { kind: "h", text: "6. No Elusión" },
    {
      kind: "p",
      text:
        `El Colector se compromete a no grabar simultáneamente para ninguna otra organización ni ` +
        `bajo ningún otro código dentro de la aplicación mientras participe en este proyecto. ` +
        `Asimismo, El Colector no contactará, solicitará, ni aceptará contratos, códigos o pagos ` +
        `directos del Cliente de TTAI, plataformas subyacentes o del proveedor de la aplicación, ` +
        `eludiendo la intermediación de La Empresa o de TTAI. Toda comunicación con el proveedor ` +
        `de la aplicación se limitará única y exclusivamente a soporte técnico básico (errores ` +
        `de inicio de sesión o instalación). Toda duda sobre pagos, revisiones u horas rechazadas ` +
        `se gestionará exclusivamente a través de La Empresa.`,
    },

    { kind: "gap" },
    { kind: "h", text: "Firmas de Conformidad" },
  ];
}

export const COLLECTOR_SIGNER_ROLE = "El Colector";
export const COMPANY_SIGNER_LABEL = "La Empresa / Director";

export interface SignatureParty {
  role: string;
  name: string;
  details: string[];
}

/**
 * Datos del bloque de firmas, en dos columnas: izquierda el colector,
 * derecha la empresa. Ambas con su fecha real de firma.
 */
export function agreementSignatures(v: AgreementVars): {
  collector: SignatureParty;
  company: SignatureParty;
} {
  return {
    collector: {
      role: COLLECTOR_SIGNER_ROLE,
      name: v.nombre.trim(),
      details: [
        `Doc. de Identidad: ${oLinea(v.cedula, LINEA_DOC)}`,
        `Fecha: ${oLinea(v.fecha, LINEA_CORTA)}`,
      ],
    },
    company: {
      role: COMPANY_SIGNER_LABEL,
      name: COMPANY_SIGNER,
      details: [`Cargo: ${COMPANY_SIGNER_ROLE}`, `Fecha: ${oLinea(v.fecha, LINEA_CORTA)}`],
    },
  };
}

export function agreementTextFor(v: AgreementVars): string {
  return buildAgreement(v)
    .map((b) => (b.kind === "gap" ? "" : b.text))
    .join("\n");
}
