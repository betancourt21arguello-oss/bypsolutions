// ============================================================
// Traduccion de los datos del formulario de ByP a los campos de
// registro.html de EmpowerLink.
//
// Solo numeros y texto. El password, la casilla de politica y el envio son
// del usuario: aqui no aparecen y no deben aparecer.
// ============================================================

import type { FormState } from "../types";

/** El portal exige cedula venezolana: solo digitos, sin V ni puntos. */
export function normalizeCedula(value: string): string {
  return value.replace(/\D/g, "").slice(-9);
}

/**
 * El portal espera el telefono en 10 digitos sin el +58, porque el prefijo
 * lo agrega el propio pais seleccionado (paisActual().dial).
 */
export function normalizePhone(value: string): string {
  let d = value.replace(/\D/g, "");
  if (d.startsWith("58")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d.slice(-10);
}

function splitName(fullName: string): { pnom: string; pape: string; sape: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    pnom: parts[0] || "",
    pape: parts[1] || "",
    sape: parts.slice(2).join(" "),
  };
}

/** birth_date llega como YYYY-MM-DD; el portal usa dia/mes/anio sueltos. */
function splitBirth(iso: string): { nacDia: string; nacMes: string; nacAnio: string } {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { nacDia: "", nacMes: "", nacAnio: "" };
  return {
    nacAnio: m[1],
    nacMes: String(Number(m[2])),
    nacDia: String(Number(m[3])),
  };
}

/**
 * El estado en el formato que espera el dropdown del portal.
 *
 * Nuestro formulario (venezuela.ts) llama "Vargas" al estado que oficialmente
 * se llama "La Guaira", y el select de EmpowerLink usa el nombre oficial. Sin
 * esta traduccion, cualquier candidato de Vargas se quedaria con el estado en
 * blanco y el alta no podria completarse.
 *
 * No hay otros desfases: los otros 23 estados coinciden literalmente.
 */
const ESTADO_ALIAS: Record<string, string> = {
  vargas: "La Guaira",
};

export function normalizeEstado(estado: string): string {
  const v = estado.trim();
  return ESTADO_ALIAS[v.toLowerCase()] ?? v;
}

/**
 * Construye el mapa de prefill que viaja por postMessage al bridge.
 * Los campos que el portal no reconoce se ignoran alli, asi que no hace
 * falta mantener una lista de ids validos aqui.
 */
export function buildPrefillValues(form: FormState): Record<string, string> {
  const { pnom, pape, sape } = splitName(form.step2_full_name);
  const birth = splitBirth(form.step2_birth_date);

  // El portal separa el nombre en nombre / primer apellido / segundo
  // apellido. "Maria Rodriguez Perez Lopez" -> Maria / Rodriguez / Perez Lopez.
  const full = form.step2_full_name.trim().split(/\s+/).filter(Boolean);
  const pnomFinal = pnom || full[0] || "";
  const papeFinal = pape || full[1] || "";
  const sapeFinal = sape || full.slice(2).join(" ");

  return {
    pnom: pnomFinal,
    pape: papeFinal,
    sape: sapeFinal,
    email: form.step2_email.trim(),
    cedula: normalizeCedula(form.step2_id_number),
    telefono: normalizePhone(form.step2_whatsapp),
    direccion: form.step2_address.trim(),
    unidad: "",
    referencia: "",
    parroquia: form.step2_parroquia.trim(),
    // El portal llama "Ciudad o municipio" a este campo, y para Venezuela
    // lo muestra como select poblado con los municipios del estado. Asi que
    // el equivalente es nuestro municipio, no la ciudad capital.
    ciudad: form.step2_municipio.trim(),
    departamento: normalizeEstado(form.step2_estado),
    nacDia: birth.nacDia,
    nacMes: birth.nacMes,
    nacAnio: birth.nacAnio,
    pais: "VE",
    entorno: "residencial",
  };
}

/** Copia de un campo para la tarjeta "ya rellenamos esto por ti". */
export interface PrefillSummaryItem {
  label: string;
  value: string;
  sensitive?: boolean;
}

/** Los mismos datos, listos para que el coach los muestre y los copie. */
export function buildPrefillSummary(form: FormState): PrefillSummaryItem[] {
  const v = buildPrefillValues(form);
  const items: PrefillSummaryItem[] = [
    { label: "Correo", value: v.email },
    { label: "Nombre", value: [v.pnom, v.pape, v.sape].filter(Boolean).join(" ") },
    { label: "Cédula", value: v.cedula },
    { label: "Teléfono", value: v.telefono },
    {
      label: "Nacimiento",
      value: [v.nacDia, v.nacMes, v.nacAnio].filter(Boolean).join("/"),
    },
    { label: "Estado", value: v.departamento },
    { label: "Parroquia", value: v.parroquia },
    { label: "Dirección", value: v.direccion },
  ];
  return items.filter((i) => i.value);
}
