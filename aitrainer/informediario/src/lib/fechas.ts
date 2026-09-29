/**
 * Reloj, ventana semanal y normalizacion de nombres.
 *
 * Estas funciones son las MISMAS reglas que usa aitrainer/podio/src/utils/racha.ts
 * (copiadas a proposito, no importadas: cada portal de aitrainer se empaqueta
 * como bundle autocontenido y comparte codigo solo por copia, igual que
 * aitrainer/apply tiene su propio supabaseClient.ts). Si cambia la regla de la
 * semana, hay que mover las dos.
 *
 * Regla de negocio:
 *   - La semana de racha abre el DOMINGO a las 8:01 pm y cierra el DOMINGO
 *     siguiente a las 8:00 pm, hora Venezuela.
 *   - Cada semana cerrada necesita >= 25h para contar como verde.
 *   - Meta diaria de referencia: 5h.
 *   - Venezuela no tiene horario de verano: UTC-4 todo el ano.
 */

export const OFFSET_CARACAS_MIN = -240;
export const HORA_APERTURA = 20;
export const MINUTO_APERTURA = 1;
export const HORA_CIERRE = 20;

/** Meta contractual: 25h por semana de racha. */
export const META_SEMANAL_HORAS = 25;
/** Meta diaria de referencia: 25h / 5 dias. */
export const META_DIARIA_HORAS = 5;

const NOMBRE_DIAS = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];
const NOMBRE_DIAS_LARGO = [
  "domingo",
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
];

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** 'YYYY-MM-DD' en hora Venezuela para un instante dado. */
export function claveCaracas(fecha: Date): string {
  const v = new Date(fecha.getTime() + OFFSET_CARACAS_MIN * 60_000);
  return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
}

export function partesCaracas(fecha: Date) {
  const v = new Date(fecha.getTime() + OFFSET_CARACAS_MIN * 60_000);
  return {
    key: `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`,
    dow: v.getUTCDay(),
    hh: v.getUTCHours(),
    mm: v.getUTCMinutes(),
  };
}

export function sumarDias(key: string, dias: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const v = new Date(Date.UTC(y, m - 1, d + dias));
  return `${v.getUTCFullYear()}-${pad2(v.getUTCMonth() + 1)}-${pad2(v.getUTCDate())}`;
}

/** Dias calendario completos entre dos claves 'YYYY-MM-DD' (hasta - desde). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000
  );
}

export function dowDe(key: string): number {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

/** "dom 20/09" */
export function fechaCorta(key: string): string {
  const [, m, d] = key.split("-");
  return `${NOMBRE_DIAS[dowDe(key)]} ${d}/${m}`;
}

/** "domingo 20/09" */
export function fechaLarga(key: string): string {
  const [, m, d] = key.split("-");
  return `${NOMBRE_DIAS_LARGO[dowDe(key)]} ${d}/${m}`;
}

/** "29 de septiembre 2026" — el formato que usa el propio grupo. */
export function fechaBonita(key: string): string {
  const [y, m, d] = key.split("-");
  return `${Number(d)} de ${MESES[Number(m) - 1]} ${y}`;
}

/**
 * Semana de racha vigente para un instante: domingo 20:01 -> domingo 20:00.
 * Si es domingo y aun no son las 20:01, la semana vigente es la que abrio el
 * domingo anterior (y que cierra HOY a las 8:00 pm).
 */
export function ventanaSemana(ahora: Date = new Date()): {
  inicio: string;
  fin: string;
} {
  const p = partesCaracas(ahora);
  const yaAbrioHoy =
    p.dow === 0 &&
    (p.hh > HORA_APERTURA || (p.hh === HORA_APERTURA && p.mm >= MINUTO_APERTURA));
  const diasAtras = p.dow === 0 ? (yaAbrioHoy ? 0 : 7) : p.dow;
  const inicio = sumarDias(p.key, -diasAtras);
  return { inicio, fin: sumarDias(inicio, 7) };
}

/**
 * Nombre comparable: sin acentos, sin espacios dobles, minusculas.
 *
 * Es el MISMO algoritmo que public._byp_norm(unaccent(...)) del lado SQL, y
 * tiene que serlo: el portal resuelve el nombre para mostrarlo y el RPC lo
 * vuelve a resolver al guardar. Si divergieran, el portal diria "detecte 6,
 * vincule 6" y la base rechazaria uno.
 */
export function normalizarNombre(nombre: string): string {
  return (nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Tokens de un nombre ya normalizado. */
export function tokens(nombre: string): string[] {
  const n = normalizarNombre(nombre);
  return n ? n.split(" ") : [];
}

/**
 * Hora de un instante en formato corto de Caracas: "8:17 a. m.".
 * Se usa para mostrar checkin_at sin que el navegador lo convierta a la zona
 * del que mira (un supervisor en otra zona no debe ver "12:17 p. m.").
 */
export function horaCaracas(iso: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const v = new Date(t + OFFSET_CARACAS_MIN * 60_000);
  const hh = v.getUTCHours();
  const mm = v.getUTCMinutes();
  const sufijo = hh < 12 ? "a. m." : "p. m.";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${pad2(mm)} ${sufijo}`;
}
