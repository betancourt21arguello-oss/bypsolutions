/** Errores de negocio del formulario de lead (duplicados). */

export type DuplicateField = "email" | "idNumber" | "whatsapp";

export const DUPLICATE_FIELD_LABEL: Record<DuplicateField, string> = {
  email: "correo electrónico",
  idNumber: "cédula",
  whatsapp: "número de WhatsApp",
};

export const DUPLICATE_FIELD_MESSAGE: Record<DuplicateField, string> = {
  email:
    "Ese correo electrónico ya tiene una preselección registrada. Usa el mismo correo solo si ya completaste el quiz; si necesitas ayuda, escríbenos por WhatsApp.",
  idNumber:
    "Esa cédula ya está registrada en el proceso. No puedes enviar el quiz dos veces con la misma identidad.",
  whatsapp:
    "Ese número de WhatsApp ya está registrado. Si ya enviaste tu quiz, tu supervisor te contactará por ese número.",
};

export class DuplicateLeadError extends Error {
  readonly fields: DuplicateField[];

  constructor(fields: DuplicateField[]) {
    super(`Lead duplicado: ${fields.map((f) => DUPLICATE_FIELD_LABEL[f]).join(", ")}`);
    this.name = "DuplicateLeadError";
    this.fields = fields;
  }
}

/** Convierte el detalle de un 23505/409 de PostgREST en campos duplicados. */
export function duplicateFieldsFromError(detail: string): DuplicateField[] {
  const fields = new Set<DuplicateField>();
  const haystack = detail.toLowerCase();
  if (/duplicate_email|email.*(unique|already|duplicate)|formulario_aitrainer_email/.test(haystack)) {
    fields.add("email");
  }
  if (
    /duplicate_id_number|id_number.*(unique|already|duplicate)|formulario_aitrainer_id_number/.test(
      haystack,
    )
  ) {
    fields.add("idNumber");
  }
  if (
    /duplicate_whatsapp|whatsapp.*(unique|already|duplicate)|formulario_aitrainer_whatsapp/.test(
      haystack,
    )
  ) {
    fields.add("whatsapp");
  }
  return [...fields];
}
