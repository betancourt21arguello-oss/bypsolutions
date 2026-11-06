/**
 * Reloj, ventana semanal y normalizacion de nombres.
 *
 * Estas funciones son las MISMAS reglas que usa aitrainer/podio/src/utils/racha.ts
 * (copiadas a proposito, no importadas: cada portal de aitrainer se empaqueta
 * como bundle autocontenido y comparte codigo solo por copia).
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

export function diaArrancado(ahora: Date = new Date()): boolean {
  const p = partesCaracas(ahora);
  return (
    p.hh > HORA_CIERRE_DIA ||
    (p.hh === HORA_CIERRE_DIA && p.mm >= MINUTO_ARRANQUE_DIA)
  );
}

export const HORA_CIERRE_DIA = 20;
export const MINUTO_ARRANQUE_DIA = 1;

export function claveDiaInforme(ahora: Date = new Date()): string {
  const hoy = claveCaracas(ahora);
  return diaArrancado(ahora) ? sumarDias(hoy, 1) : hoy;
}

export function ventanaDiaInforme(fecha: string): {
  inicio: string;
  fin: string;
  inicioTexto: string;
  finTexto: string;
  texto: string;
} {
  const inicio = sumarDias(fecha, -1);
  const dd = (k: string) => `${Number(k.split("-")[2])}/${Number(k.split("-")[1])}`;
  const inicioTexto = `${dd(inicio)} 8:01 pm`;
  const finTexto = `${dd(fecha)} 8:00 pm`;
  return { inicio, fin: fecha, inicioTexto, finTexto, texto: `del ${inicioTexto} al ${finTexto}` };
}

export function msParaRotarDia(ahora: Date = new Date()): number {
  const p = partesCaracas(ahora);
  const minutosDia = p.hh * 60 + p.mm;
  const corte = HORA_CIERRE_DIA * 60 + MINUTO_ARRANQUE_DIA;
  const faltan = minutosDia < corte ? corte - minutosDia : 1440 - minutosDia + corte;
  const resto = ahora.getTime() % 60_000;
  return faltan * 60_000 - resto;
}

export function textoHastaRotar(ms: number): string {
  if (ms <= 0) return "ahora";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `en ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `en ${h} h` : `en ${h} h ${m} min`;
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000
  );
}

export function dowDe(key: string): number {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

export function fechaCorta(key: string): string {
  const [, m, d] = key.split("-");
  return `${NOMBRE_DIAS[dowDe(key)]} ${d}/${m}`;
}

export function fechaLarga(key: string): string {
  const [, m, d] = key.split("-");
  return `${NOMBRE_DIAS_LARGO[dowDe(key)]} ${d}/${m}`;
}

export function fechaBonita(key: string): string {
  const [y, m, d] = key.split("-");
  return `${Number(d)} de ${MESES[Number(m) - 1]} ${y}`;
}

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

export function normalizarNombre(nombre: string): string {
  return (nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function tokens(nombre: string): string[] {
  const n = normalizarNombre(nombre);
  return n ? n.split(" ") : [];
}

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
