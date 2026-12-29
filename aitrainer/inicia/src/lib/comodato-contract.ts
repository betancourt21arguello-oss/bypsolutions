import type { ContractBlock } from "../../../apply/headmountContract";

export const COMODATO_VERSION = "comodato-headmount-inicia-v1";
export const HORAS_PARA_CONSERVAR_HEADMOUNT = 51;

export type Comodatario = { nombre: string; cedula: string; domicilio: string };
export type ContratoFirmado = { hash: string; firmadoAt: string };

export function contratoComodato({ nombre, cedula, domicilio }: Comodatario): ContractBlock[] {
  return [
    { kind: "h", text: "CONTRATO DE COMODATO DE BIENES MUEBLES" },
    { kind: "p", text: "Headmount para recolección de datos y captura visual para IA" },
    { kind: "p", text: `Entre ByP Solutions BPO, con domicilio en Maracay, Venezuela, en adelante EL COMODANTE, y ${nombre}, persona mayor de edad, titular de la cédula de identidad N.º ${cedula}, con domicilio en ${domicilio}, en adelante EL COMODATARIO, se conviene lo siguiente:` },
    { kind: "h", text: "PRIMERA. Objeto y entrega" },
    { kind: "p", text: "EL COMODANTE entrega en préstamo gratuito un (1) headmount o soporte de cabeza para teléfono en buen estado de funcionamiento. El envío se realiza sin costo a la oficina ZOOM coordinada con EL COMODATARIO. La firma de este documento no acredita que el equipo ya fue recibido." },
    { kind: "h", text: "SEGUNDA. Uso exclusivo" },
    { kind: "p", text: "El equipo se destina exclusivamente a la recolección de datos mediante captura visual para el entrenamiento de IA dentro del proyecto. No se permite el uso personal, comercial ajeno al proyecto ni cualquier otro uso no autorizado." },
    { kind: "h", text: "TERCERA. Duración y transferencia de propiedad" },
    { kind: "p", text: `El comodato comienza cuando EL COMODATARIO recibe el equipo y dura hasta que complete ${HORAS_PARA_CONSERVAR_HEADMOUNT} horas aprobadas de grabación en el programa. Cumplida esa condición, el headmount pasa a ser de su propiedad. Si el contrato termina antes de completar las horas, deberá devolverlo según la cláusula sexta.` },
    { kind: "h", text: "CUARTA. Obligaciones de EL COMODATARIO" },
    { kind: "p", text: "EL COMODATARIO debe cuidar el equipo y sus accesorios, conservarlos en buen estado y no modificarlos, cederlos, arrendarlos ni entregarlos a terceros sin autorización." },
    { kind: "h", text: "QUINTA. Responsabilidad" },
    { kind: "p", text: "EL COMODATARIO responde por el daño o la pérdida imputable a su negligencia y deberá reponer el bien o indemnizar su valor comercial actualizado. Se exceptúan el desgaste normal por uso autorizado y el caso fortuito o la fuerza mayor debidamente acreditados." },
    { kind: "h", text: "SEXTA. Restitución" },
    { kind: "p", text: "Si EL COMODATARIO deja el proyecto o el contrato termina antes de que alcance las horas aprobadas requeridas, deberá avisar al supervisor por escrito y devolver el equipo con sus accesorios, salvo el desgaste normal. La devolución se hará mediante envío con cobro a destino a la oficina ZOOM que indique el supervisor." },
    { kind: "h", text: "SÉPTIMA. Terminación" },
    { kind: "p", text: "El contrato puede terminar por cumplimiento de las horas requeridas, mutuo acuerdo, cierre del proyecto, notificación escrita con una semana de antelación, incumplimiento o necesidad urgente del COMODANTE en los casos previstos por ley." },
    { kind: "h", text: "OCTAVA. Jurisdicción y domicilio" },
    { kind: "p", text: "Para efectos del presente contrato, las partes eligen como domicilio especial la ciudad de Caracas, sin perjuicio de las normas imperativas aplicables." },
    { kind: "h", text: "NOVENA. Disposiciones generales" },
    { kind: "p", text: "El contrato se rige por las disposiciones sobre comodato del Código Civil venezolano y las demás normas aplicables." },
  ];
}

export async function generarContratoFirmado(
  persona: Comodatario,
  bloques: readonly ContractBlock[],
  firma: Uint8Array,
  fecha: Date,
) {
  const { buildSignedContractPdf } = await import("../../../apply/contractPdf");
  const { bytes } = await buildSignedContractPdf(
    { ...persona, direccion: persona.domicilio, oficina: "", inicio: "", fin: "" },
    firma,
    fecha,
    { blocks: bloques, version: COMODATO_VERSION },
  );
  const data = new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return {
    blob: new Blob([data], { type: "application/pdf" }),
    hash,
    firmadoAt: fecha.toISOString(),
  };
}
