/**
 * ============================================================================
 * LOGIN DE HOY — "¿quién no está trabajando?" (Panel / Mi equipo)
 * ============================================================================
 * Módulo puro, sin red: recibe filas ya leídas y devuelve contadores. Todo lo
 * que hace red vive en src/hooks/useLoginHoy.ts.
 *
 * Regla de negocio (idéntica a aitrainer/informediario/src/lib/metricas.ts:135-139
 * y a su comentario, que se copia aquí para que el criterio se pueda defender):
 *
 *   tieneLogin = tieneCheckin || horasHoy > 0 || tieneLoginMinute
 *
 * Las TRES señales cuentan: el check-in (aviso explícito en el grupo), las horas
 * del portal (producción real) y el login automático contra la API de Minute
 * (public.minute_login_dia, la segunda fuente de verdad cuando el scraper
 * horario no ha pasado o viene retrasado). Un agente que entró a trabajar SÍ
 * entró; pintarlo de rojo generaría una incidencia falsa.
 *
 * Denominador: los miembros CON headmount. Los placeholders
 * "Asesor Comercial 001..015" no son personas, y los que todavía no recibieron
 * headmount no tienen forma de haber entrado al podio, así que contarlos como
 * "sin login" sería ruido. Se declaran aparte en `sinHeadmount`.
 *
 * NO se portan de `metricas.ts`: `horaInicio`, `es_provisional` ni la ventana de
 * semana. En un panel de supervisor no hay una ventana de check-in que pegar, y
 * la ventana semanal ya la calcula src/lib/racha.ts.
 *
 * ---------------------------------------------------------------------------
 * MEDIDO EN VIVO (scripts/_verify_login_hoy_live.mjs, 2026-10-01) — dos cosas
 * que el diseño asumia y no son ciertas:
 *
 * 1. `podio_hoy.horas_del_dia` llega como NUMBER, no como texto. `parseHoras` de
 *    racha.ts es parseFloat y trata los dos igual, asi que no hay perdida; el
 *    chequeo del verificador es de comportamiento ("ninguna fila con horas cae a
 *    0"), no de tipo.
 *
 * 2. `head_mount` (get_informe_roster) y `tiene_headmount` (get_equipo_global) NO
 *    son el mismo dato: difieren en 10 de 54 personas, y los 10 son
 *    `head_mount='entregado'` con `tiene_headmount=false`. Por eso el denominador
 *    de esta tarjeta (44) NO es el de informedediario (69). El contraste de
 *    numeros compara el CRITERIO sobre el mismo denominador, no los totales: con
 *    el mismo denominador, `conLogin` y los `verdes` de metricas.ts coinciden en
 *    16/16, persona por persona.
 *
 * El criterio en si es identico al de metricas.ts; lo que cambia es a quien se le
 * pregunta. Si alguna vez hay que unificar, es una decision de negocio: quien
 * tiene head_mount='entregado' pero tiene_headmount=false no entra a la tarjeta.
 */

import { META_DIARIA_HORAS, OFFSET_CARACAS_MIN, normalizarNombre } from './racha';

/**
 * Día operativo de Venezuela: día anterior 8:01 pm -> día en curso 8:00 pm.
 *
 * Es la misma regla que `claveDiaInforme()` de
 * components/InformeDiario/lib/fechas.ts y la que usa el chequeo automático de
 * Minute. Se replica aquí (en vez de importar el módulo del informe) porque
 * este archivo es puro y lo consume también el hook del Panel.
 *
 * Después de las 8:01 pm la etiqueta ya es el día siguiente. Antes de esa hora,
 * es el día calendario.
 */
export function claveDiaOperativo(ahora: Date = new Date()): string {
  const v = new Date(ahora.getTime() + OFFSET_CARACAS_MIN * 60_000);
  const hh = v.getUTCHours();
  const mm = v.getUTCMinutes();
  const despuesCorte = hh > 20 || (hh === 20 && mm >= 1);
  const d = new Date(
    Date.UTC(
      v.getUTCFullYear(),
      v.getUTCMonth(),
      v.getUTCDate() + (despuesCorte ? 1 : 0)
    )
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export interface LoginHoyMiembro {
  nombre: string;
  /** El flag viene de get_equipo_global (get_equipo no lo trae). */
  tieneHeadmount: boolean;
  horasHoy: number;
  tieneCheckin: boolean;
  /**
   * Fallback: public.minute_login_dia dice que el agente inició una sesión o
   * produjo >= 1 minuto en la ventana operativa de Venezuela. Solo cuenta si la
   * fila es confiable (no se toma un error de Minute como "no entró").
   */
  tieneLoginMinute?: boolean;
}

export interface ResumenLoginHoy {
  /** Con headmount — el denominador de los cuatro contadores. */
  evaluados: number;
  /** Fuera del denominador; se declara aparte para poder defender el número. */
  sinHeadmount: number;
  conLogin: number;
  sinLogin: number;
  /** horasHoy >= META_DIARIA_HORAS */
  conMeta: number;
  sinMeta: number;
}

/** Criterio único de "entró hoy". Ver la cabecera del módulo. */
export function tieneLoginHoy(
  m: Pick<LoginHoyMiembro, 'tieneCheckin' | 'horasHoy' | 'tieneLoginMinute'>
): boolean {
  return m.tieneCheckin || m.horasHoy > 0 || m.tieneLoginMinute === true;
}

/** ¿Alcanzó la meta de horas del día? */
export function cumpleMetaHoy(horasHoy: number): boolean {
  return horasHoy >= META_DIARIA_HORAS;
}

function resumenVacio(): ResumenLoginHoy {
  return {
    evaluados: 0,
    sinHeadmount: 0,
    conLogin: 0,
    sinLogin: 0,
    conMeta: 0,
    sinMeta: 0,
  };
}

/**
 * Cruce de `nombres` (el roster de get_equipo, que NO trae tiene_headmount)
 * contra el global, indexado por normalizarNombre.
 *
 * `get_equipo` y `get_equipo_global` no escriben los nombres igual (tildes,
 * espacios, mayúsculas), por eso el cruce NUNCA es por `===`. Sobre dos
 * nombres que colisionan al normalizar gana el primer `true`: ante la duda,
 * contar a alguien dentro del denominador es menos dañino que ocultarlo.
 */
export function cruzarHeadmount(
  nombres: readonly string[],
  global: readonly { nombre: string; tiene_headmount: boolean }[]
): Map<string, boolean> {
  const fuente = new Map<string, boolean>();
  for (const m of global) {
    const k = normalizarNombre(m.nombre);
    if (!k) continue;
    const prev = fuente.get(k);
    if (prev === undefined) fuente.set(k, Boolean(m.tiene_headmount));
    else if (m.tiene_headmount && !prev) fuente.set(k, true);
  }

  const out = new Map<string, boolean>();
  for (const nombre of nombres) {
    const k = normalizarNombre(nombre);
    if (!k) continue;
    // Un nombre que no cruza queda como `false` (fuera del denominador), NO
    // como "sin login": no encontrada ≠ sin login.
    out.set(k, fuente.get(k) ?? false);
  }
  return out;
}

/** Los cuatro contadores + el pie que explica el denominador. */
export function construirLoginHoy(miembros: readonly LoginHoyMiembro[]): ResumenLoginHoy {
  const r = resumenVacio();
  for (const m of miembros) {
    if (!m.tieneHeadmount) {
      r.sinHeadmount++;
      continue;
    }
    r.evaluados++;
    if (tieneLoginHoy(m)) r.conLogin++;
    else r.sinLogin++;
    if (cumpleMetaHoy(m.horasHoy)) r.conMeta++;
    else r.sinMeta++;
  }
  return r;
}

/** Miembros con headmount que NO entraron hoy (la lista de la alerta). */
export function sinLogin(miembros: readonly LoginHoyMiembro[]): LoginHoyMiembro[] {
  return miembros.filter((m) => m.tieneHeadmount && !tieneLoginHoy(m));
}

/** Miembros con headmount que no llegaron a la meta diaria. */
export function sinMeta(miembros: readonly LoginHoyMiembro[]): LoginHoyMiembro[] {
  return miembros.filter((m) => m.tieneHeadmount && !cumpleMetaHoy(m.horasHoy));
}

/**
 * Nombres del roster que no aparecieron ni en podio_hoy ni en el parte de
 * check-in. Se loguean para diagnosticar un desajuste de escritura entre
 * `podio_hoy` y `equipo_empowerlink`, pero NO se cuentan como "sin login".
 */
export function noEncontrados(
  miembros: readonly LoginHoyMiembro[],
  vistos: ReadonlySet<string>
): string[] {
  return miembros
    .filter((m) => !vistos.has(normalizarNombre(m.nombre)))
    .map((m) => m.nombre);
}