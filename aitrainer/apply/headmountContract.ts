// ============================================================
// Contrato de comodato del Headmount
// ------------------------------------------------------------
// UNA sola fuente de verdad para el texto, y la usan tres cosas:
//
//   1. el paso 6 del formulario (`ContractStep.tsx`), que lo muestra en una
//      caja con scroll y que el candidato tiene que leer antes de firmar;
//   2. el PDF que se descarga al firmar (`contractPdf.ts`);
//   3. lo que se guarda en la base (version + hash), para poder demostrar
//      QUE texto se firmo si algun dia se cuestiona.
//
// Que el PDF no se escriba a mano en un segundo sitio es lo importante: si la
// pantalla dice una cosa y el PDF dice otra, el documento firmado no es el
// documento que el candidato leyo, y eso no sirve como prueba de nada.
//
// LOS BLOQUES
// ------------------------------------------------------------
// El contrato es texto plano con una jerarquia debil (titulos, parrafos y
// listas con letras). Se modela con cuatro bloques y no con mas:
//
//   h    titulo, subtitulo o encabezado de clausula
//   p    parrafo corrido
//   li   inciso con letra (a), b), c)...)
//   gap  blanco vertical
//
// Los dos renderizadores (React y pdf-lib) recorren la misma lista, asi que
// anadir una clausula es anadir un bloque y ya esta en los dos sitios.
// ============================================================

/**
 * Version del documento. Va dentro del PDF y en la columna `document_version`
 * de la base.
 *
 * Se cambia a mano cuando el texto cambia de verdad. Es lo que permite
 * responder "el candidato firmo la version X" sin ambiguedad: si el contrato
 * se edita sin subir esto, dos candidatos con el mismo texto legitimo
 * aparecen como si hubieran firmado documentos distintos.
 */
export const CONTRACT_VERSION = "comodato-headmount-v1";

/** El COMODANTE. El COMODATARIO es siempre el candidato. */
export const COMODANTE = "ByP Solutions BPO";

export type ContractBlock =
  | { kind: "h"; text: string }
  | { kind: "p"; text: string }
  | { kind: "li"; text: string }
  | { kind: "gap" };

/** Lo que se rellena con los datos del candidato. */
export interface ContractParty {
  /** Nombre y apellidos, tal y como se guardan en `recruits.full_name`. */
  nombre: string;
  /** Con prefijo y guion: "V-12345678". Es como lo muestra el contrato. */
  cedula: string;
  /** Direccion de entrega. El contrato la nombra "de este domicilio". */
  direccion: string;
  /** Oficina ZOOM donde se retira el equipo. */
  oficina: string;
}

/**
 * La parte que se arma con los datos de una postulacion.
 *
 * Los huecos que aun no se han rellenado se muestran como lineas, que es
 * exactamente como se ven en el PDF en blanco. Un campo vacio NO se
 * sustituye por la palabra "pendiente": en un contrato, un hueco vacio es
 * un hueco, y disimularlo con texto es peor.
 */
export interface ContractVars extends ContractParty {
  /** "29 de septiembre de 2026". */
  inicio: string;
  /** "29 de octubre de 2026". */
  fin: string;
}

const LINEA = "____________________________";

/** Deja el nombre como esta: si el candidato no escribio nada, queda la linea. */
function nombreO_linea(nombre: string): string {
  return nombre.trim() ? nombre.trim() : LINEA;
}

/** "V-12345678" -> "N° V-12345678"; sin cedula -> "N° V- ______". */
function cedulaO_linea(cedula: string): string {
  const limpio = cedula.trim();
  return limpio ? `N° ${limpio}` : `N° V- ${LINEA}`;
}

/** Direccion y fechas: si faltan, queda la linea del contrato original. */
function textoO_linea(valor: string, linea: string = LINEA): string {
  return valor.trim() ? valor.trim() : linea;
}

/**
 * Arma los bloques del contrato con los datos de una postulacion.
 *
 * Se llama una vez al renderizar la pantalla y otra al generar el PDF, con el
 * MISMO objeto. Si se llamo con datos distintos, el PDF no seria el documento
 * que se leyo: por eso la funcion es pura y no lee el formulario.
 */
export function buildContract(v: ContractVars): ContractBlock[] {
  return [
    { kind: "h", text: "CONTRATO DE COMODATO DE BIENES MUEBLES" },
    {
      kind: "p",
      text: "(Headmount para Recolección de Datos – Captura Visual para IA)",
    },
    { kind: "gap" },
    {
      kind: "p",
      text:
        `Entre nosotros, ${COMODANTE}, de este domicilio en adelante denominado ` +
        `\u201cEL COMODANTE\u201d, y ${nombreO_linea(v.nombre)}, venezolana, mayor de edad, ` +
        `titular de la cédula de identidad ${cedulaO_linea(v.cedula)}, de este domicilio ` +
        `(${textoO_linea(v.direccion)}), en adelante denominado \u201cEL COMODATARIO\u201d. ` +
        `Declaramos tener capacidad legal para celebrar el presente contrato y convenimos lo siguiente:`,
    },
    { kind: "gap" },
    {
      kind: "p",
      text:
        `I. EL COMODANTE declara dar en comodato el siguiente bien mueble: UN (1) un ` +
        `Headmount o soporte de cabeza para teléfono, en perfecto estado de funcionamiento ` +
        `y conservación.`,
    },
    {
      kind: "p",
      text:
        `II. EL COMODATARIO declara recibir el bien en comodato de forma gratuita, en el ` +
        `estado descrito, y conocer el uso exclusivo al que se destinan.`,
    },
    { kind: "gap" },
    { kind: "h", text: "CLÁUSULAS" },
    { kind: "h", text: "PRIMERA. Objeto." },
    {
      kind: "p",
      text:
        `EL COMODANTE entrega en comodato a EL COMODATARIO el bien descrito en la ` +
        `Declaración I, para que este lo utilice conforme a las estipulaciones del presente ` +
        `contrato. La entrega se realiza por envío a la oficina de Zoom más cercana al ` +
        `comodatario sin costo.`,
    },
    { kind: "h", text: "SEGUNDA. Uso exclusivo." },
    {
      kind: "p",
      text:
        `El bien se entrega única y exclusivamente para fines de Recolección de Datos: ` +
        `Entrenamiento de Captura Visual para IA. EL COMODATARIO se compromete a ` +
        `destinarlo únicamente a este sin que pueda ser utilizado para fines personales, ` +
        `comerciales distintos o cualquier otro uso no autorizado.`,
    },
    { kind: "p", text: "Queda prohibido cualquier uso distinto al pactado." },
    { kind: "h", text: "TERCERA. Duración." },
    {
      kind: "p",
      text:
        `El presente contrato tendrá una duración de 1 mes, contados a partir de ` +
        `${textoO_linea(v.inicio)} de ${new Date().getFullYear()} hasta el ${textoO_linea(v.fin)}.`,
    },
    {
      kind: "p",
      text:
        `Al vencimiento de este plazo, si el COMODATARIO logró completar 100 horas ` +
        `aprobadas, el equipo Headmount pasa a ser de su propiedad. En consecuencia, para dar ` +
        `por terminado el contrato y evitar las sanciones de ley aplicables, debe completar el ` +
        `mínimo de 100 horas aprobadas, en caso contrario deberá entregar el bien mueble al ` +
        `supervisor asignado por medio de envío cobro destino a la oficina Zoom que le indique ` +
        `su supervisor, debiendo notificar de manera expresa y por escrito con antelación.`,
    },
    { kind: "h", text: "CUARTA. Obligaciones de EL COMODATARIO." },
    {
      kind: "li",
      text:
        `Cuidar los bienes como un buen padre de familia, manteniéndolo en perfecto estado ` +
        `de conservación y funcionamiento.`,
    },
    {
      kind: "li",
      text:
        `Responder por cualquier daño, deterioro, pérdida o extravío de los equipos, salvo ` +
        `caso fortuito o fuerza mayor debidamente probado.`,
    },
    {
      kind: "li",
      text: `No realizar modificaciones, alteraciones ni instalaciones de software/hardware no autorizadas.`,
    },
    {
      kind: "li",
      text: `No ceder, subarrendar ni transferir el bien a terceros ajenos al proyecto.`,
    },
    { kind: "h", text: "QUINTA. Responsabilidad." },
    {
      kind: "p",
      text:
        `EL COMODATARIO es el único responsable del cuidado, custodia y buen uso del ` +
        `dispositivo, incluyendo aquellos entregados a voluntarios. En caso de daño o pérdida ` +
        `imputable a negligencia, deberá reponer el bien o indemnizar a EL COMODANTE por su ` +
        `valor comercial actualizado.`,
    },
    { kind: "h", text: "SEXTA. Restitución." },
    {
      kind: "p",
      text:
        `En caso de no continuar con el proyecto y no lograr el mínimo de horas requeridas ` +
        `EL COMODATARIO deberá devolver el bien en el mismo estado en que lo recibió, junto con ` +
        `todos sus accesorios y en el lugar que indique EL COMODANTE.`,
    },
    { kind: "h", text: "SÉPTIMA. Terminación." },
    { kind: "p", text: "El contrato podrá terminar por:" },
    { kind: "li", text: "Mutuo acuerdo de las partes." },
    {
      kind: "li",
      text:
        `Vencimiento del proyecto o notificación por escrito de terminación con una semana de ` +
        `antelación.`,
    },
    {
      kind: "li",
      text: `Incumplimiento de cualquiera de las obligaciones por parte de EL COMODATARIO.`,
    },
    {
      kind: "li",
      text: `Necesidad urgente de EL COMODANTE (art. 1.732 del Código Civil).`,
    },
    { kind: "h", text: "OCTAVA. Jurisdicción y domicilio." },
    {
      kind: "p",
      text:
        `Para todos los efectos del presente contrato, las partes eligen como domicilio ` +
        `especial la ciudad de Caracas.`,
    },
    { kind: "h", text: "NOVENA. Disposiciones generales." },
    {
      kind: "p",
      text:
        `El presente contrato se rige por los artículos 1.724 y siguientes del Código Civil ` +
        `venezolano y demás normas aplicables. En Caracas, a la fecha de su presentación.`,
    },
  ];
}

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** `new Date()` -> "29 de septiembre de 2026". Es el formato que usa el contrato. */
export function fechaLarga(d: Date): string {
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

/**
 * La ventana del contrato: 1 mes desde hoy (cláusula TERCERA).
 *
 * "1 mes" se cuenta por CALENDARIO, no como "hoy + 30 días": un mes de
 * comodato que termina el 31 en vez del 29 es exactamente el tipo de detalle
 * que después se discute.
 *
 * El dia se recorta al ULTIMO dia del mes de destino cuando hace falta, y
 * no se deja que `setMonth` lo resuelva solo. `setMonth` desborda: quien firma
 * el 31 de enero obtendría "31 de febrero", que Postgres (y el calendario)
 * normalizan a 3 de marzo, o sea un mes y tres dias de comodato. El recorte
 * se hace con `new Date(anio, mes + 2, 0)`, que es "el dia 0 del mes de dos
 * meses despues", es decir el ultimo dia del mes siguiente.
 */
export function ventanaComodato(hoy: Date = new Date()): { inicio: string; fin: string } {
  const anio = hoy.getFullYear();
  const mes = hoy.getMonth(); // 0 = enero
  const ultimoDiaDelDestino = new Date(anio, mes + 2, 0).getDate();
  const dia = Math.min(hoy.getDate(), ultimoDiaDelDestino);
  return {
    inicio: fechaLarga(hoy),
    fin: fechaLarga(new Date(anio, mes + 1, dia)),
  };
}

/**
 * Convierte una data URL (`data:image/png;base64,...`) en bytes.
 *
 * La firma sale del canvas como data URL, y lo que necesitan tanto pdf-lib
 * (`embedPng`) como Storage son bytes. Se usa `fetch` con la data URL en vez
 * de traer un decodificador de base64: el navegador ya sabe hacerlo, ocupa
 * cero codigo y no hay que mantenerlo.
 *
 * `Uint8Array` y no `ArrayBuffer` porque es lo que espera `embedPng` y lo que
 * viaja por `uploadFileToSupabase`.
 */
export async function dataUrlToBytes(dataUrl: string): Promise<Uint8Array> {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  return new Uint8Array(buf);
}

/**
 * El texto plano del contrato, para poder hashearlo.
 *
 * No es para mostrarlo (para eso estan los bloques): es para guardar en la
 * base el hash EXACTO de lo que se firmo. Asi, si un dia se cuestiona que
 * texto vio el candidato, se compara el hash guardado con el hash de esta
 * version y se sabe si eran el mismo documento.
 */
export function contractTextFor(v: ContractVars): string {
  return buildContract(v)
    .map((b) => (b.kind === "gap" ? "" : b.text))
    .join("\n");
}

