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

/**
 * Corte del dia operativo del INFORME (no de la semana).
 *
 * El dia termina a las 8:00 pm y el siguiente arranca a las 8:01 pm: hay UN
 * minuto (las 20:00 exactas) entre ambos, y ese minuto es del dia que se
 * acaba de cerrar. Por eso el corte esta en 20:01 y no en 20:00 — es la misma
 * convencion que ya usa la semana (domingo 20:01 -> domingo 20:00).
 *
 * Que el dia se cierre a las 8 pm y no a medianoche no es un detalle de reloj:
 * los check-ins se pegan a mano DESPUES de cerrar el dia (el supervisor
 * recoge el bloque del grupo al final del turno), asi que si la clave del
 * informe saltara a medianoche, a las 8:30 pm todavia estariamos escribiendo
 * sobre el dia que ya se cerro y el parte caeria en la fecha equivocada.
 */
export const HORA_CIERRE_DIA = 20;
export const MINUTO_ARRANQUE_DIA = 1;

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

/** ¿Ya arranco el dia de hoy (8:01 pm) o todavia sigue el de ayer? */
export function diaArrancado(ahora: Date = new Date()): boolean {
  const p = partesCaracas(ahora);
  return (
    p.hh > HORA_CIERRE_DIA ||
    (p.hh === HORA_CIERRE_DIA && p.mm >= MINUTO_ARRANQUE_DIA)
  );
}

/**
 * Clave del dia del INFORME: el dia que esta corriendo AHORA, no el del calendario.
 *
 *   antes de las 8:01 pm  ->  clave de HOY   (el dia sigue vivo)
 *   8:01 pm en adelante   ->  clave de MAÑANA (el dia de hoy ya cerro)
 *
 * Ojo con el nombre: esto NO es `claveCaracas()`. `claveCaracas` responde "¿que
 * fecha dice el reloj?"; esta responde "¿que dia del informe estoy mirando?".
 * Entre las 8:00 pm y la medianoche las dos dan cosas distintas, y es justo ahi
 * donde el supervisor pega el check-in del dia que acaba de cerrar.
 *
 * Se usa la MISMA regla que la semana (abrir a las 20:01), para que el dia del
 * informe y la semana de racha no se corten en instants distintos: si el dia
 * cerrara a medianoche y la semana a las 8:01 pm, el lunes a las 9 pm el informe
 * contaria un dia que la semana todavia no ha contabilizado.
 */
export function claveDiaInforme(ahora: Date = new Date()): string {
  const hoy = claveCaracas(ahora);
  return diaArrancado(ahora) ? sumarDias(hoy, 1) : hoy;
}

/**
 * La ventana REAL del dia del informe, en piezas que se pueden mostrar.
 *
 * El dia D del informe no es el dia D de calendario: corre de
 * `D-1 20:01` a `D 20:00`. Devolver solo la clave `D` obligaba a la pantalla a
 * decir "2 de octubre" sin mas, que es justo la confusion que hay que evitar —
 * a las 10 am del 2 de octubre, parte de esas horas se produjo la NOCHE DEL 1.
 *
 * Se expone aparte de `claveDiaInforme` (que sigue devolviendo la clave, porque
 * asi la usan el resto de consultas) para que quien muestre la fecha pueda
 * decir de verdad de que periodo esta hablando.
 */
export function ventanaDiaInforme(fecha: string): {
  /** Clave del dia de calendario en que ABRE (el anterior, 20:01). */
  inicio: string;
  /** Clave del dia de calendario en que CIERRA (el de `fecha`, 20:00). */
  fin: string;
  /** "1/10 8:01 pm" */
  inicioTexto: string;
  /** "2/10 8:00 pm" */
  finTexto: string;
  /** "del 1/10 8:01 pm al 2/10 8:00 pm" */
  texto: string;
} {
  const inicio = sumarDias(fecha, -1);
  const dd = (k: string) => `${Number(k.split("-")[2])}/${Number(k.split("-")[1])}`;
  const inicioTexto = `${dd(inicio)} 8:01 pm`;
  const finTexto = `${dd(fecha)} 8:00 pm`;
  return { inicio, fin: fecha, inicioTexto, finTexto, texto: `del ${inicioTexto} al ${finTexto}` };
}

/**
 * Hora (Caracas) a la que el informe rota solo al dia siguiente.
 *
 * Se usa para programar el temporizador de renovacion: el portal se deja
 * abierto en una tablet durante el turno, y si nadie recarga a las 8:01 pm
 * seguiria mostrando el dia cerrado con todos sus datos viejos.
 */
export function msParaRotarDia(ahora: Date = new Date()): number {
  const p = partesCaracas(ahora);
  const minutosDia = p.hh * 60 + p.mm;
  const corte = HORA_CIERRE_DIA * 60 + MINUTO_ARRANQUE_DIA;
  const faltan = minutosDia < corte ? corte - minutosDia : 1440 - minutosDia + corte;
  // Segundos y milisegundos del instante actual: sin esto, rotaria hasta 59 s tarde.
  const resto = ahora.getTime() % 60_000;
  return faltan * 60_000 - resto;
}

/** "en 42 min", "en 3 h 12 min" — para el aviso de renovacion. */
export function textoHastaRotar(ms: number): string {
  if (ms <= 0) return "ahora";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `en ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `en ${h} h` : `en ${h} h ${m} min`;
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
