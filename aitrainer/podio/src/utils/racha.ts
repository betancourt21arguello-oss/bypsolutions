import { RangoSemana } from "../types";

/**
 * ============================================================================
 * SISTEMA DE RACHAS — utilidades compartidas (fechas, ventana, constantes)
 * ============================================================================
 * Regla de negocio:
 *   - La semana de racha abre el DOMINGO a las 8:01 pm (hora Venezuela) y cierra
 *     el DOMINGO siguiente a las 8:00 pm.
 *   - Cada semana cerrada debe tener >= 25h aprobadas para contar como racha.
 *   - La racha NO cambia la tarifa: las horas del mes se pagan a $2.00/h hasta
 *     100h y a $2.50/h de ahí en adelante, con racha o sin ella
 *     (ver utils/tarifas.ts).
 *   - Meta diaria de referencia: 5h/día. Si un día se produjo menos, hay que
 *     recuperar esas horas en los días siguientes o trabajar sábado/domingo.
 *   - 4 semanas verdes en el mes = meta del mes (4 x 25h = 100h).
 *
 * QUÉ SE SACÓ DE ACÁ Y POR QUÉ:
 *   Este archivo antes contenía TODO el motor de la racha (indexarSnapshots,
 *   computeRacha, construirRachaMap), que media sobre `horas_aprobadas` de
 *   equipo_snapshot. Ese motor se mudó a utils/rachaDaily.ts y ahora mide sobre
 *   las horas REALES por día de daily_podio, porque el modelo de snapshots
 *   tenía tres bugs que no se arreglaban sumando mejor (deltas negativos de QC
 *   truncados a 0, desfase del snapshot de la 01:13, y CURRENT_DATE en UTC).
 *   Ver el encabezado de rachaDaily.ts para el detalle.
 *
 *   Acá queda solo lo que NO depende de la fuente de datos: el reloj de Caracas,
 *   la ventana de la semana, los nombres de los días y las metas. Eso lo
 *   comparten rachaDaily.ts y los componentes, así que vive en un solo lugar.
 *
 *   DIAS_HISTORIAL_RACHA y HORA_SNAPSHOT_DISPONIBLE se conservaron por
 *   compatibilidad con imports externos; la ventana real la pide
 *   rachaDaily.DIAS_HISTORIAL_DAILY.
 * ============================================================================
 */

/** Venezuela no tiene horario de verano: UTC-4 todo el año. */
export const OFFSET_CARACAS_MIN = -240;
export const HORA_APERTURA = 20;
export const MINUTO_APERTURA = 1;
export const HORA_CIERRE = 20;

export const META_SEMANAL_HORAS = 25;
export const META_DIARIA_HORAS = 5;
export const VERDES_META_MES = 4;

/** Días de snapshots que se piden a Supabase (y ventana que se evalúa). */
export const DIAS_HISTORIAL_RACHA = 60;
/**
 * Semanas cerradas que se piden y se evalúan.
 *
 * 8 completas lun→dom (56 días): es lo que cubre la ventana de filas diarias
 * pedida (DIAS_HISTORIAL_DAILY=75) sin huecos al pintar el historial. La RPC
 * trae 8 filas de podio_semanal por persona como respaldo.
 */
export const SEMANAS_EVALUADAS = 8;
/**
 * Hora (Caracas) a la que se considera que el snapshot del día ya debería
 * existir (el exportador corre ~01:13; se deja margen). Antes de esa hora el
 * valor en vivo es una buena aproximación del borde del día; después, si no hay
 * snapshot, se prefiere una muestra previa antes que inflar la semana cerrada
 * con horas que ya pertenecen a la semana nueva.
 */
export const HORA_SNAPSHOT_DISPONIBLE = 3;

const NOMBRE_DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const NOMBRE_DIAS_LARGO = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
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

/** Días calendario completos entre dos claves 'YYYY-MM-DD' (hasta - desde). */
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

/**
 * Semana de racha vigente para un instante: domingo 20:01 → domingo 20:00.
 * Si es domingo y aún no son las 20:01, la semana vigente es la que abrió el
 * domingo anterior (y que cierra HOY a las 8:00 pm).
 *
 * Las FILAS diarias de esa semana son lunes→domingo (`desdeFilas`..`fin`):
 * la fila del lunes ya contiene la jornada domingo 20:01 → lunes 20:00, así
 * que sumar inicio..fin inclusive duplicaría la jornada del domingo de
 * cierre (bug corregido el 2026-12-28, caso Karegly: +5.3h/+3.6h contadas
 * dos veces). Quien sume filas debe usar desdeFilas..hastaFilas (7 filas).
 */
export function ventanaSemana(ahora: Date = new Date()): RangoSemana {
  const p = partesCaracas(ahora);
  const yaAbrioHoy =
    p.dow === 0 && (p.hh > HORA_APERTURA || (p.hh === HORA_APERTURA && p.mm >= MINUTO_APERTURA));
  const diasAtras = p.dow === 0 ? (yaAbrioHoy ? 0 : 7) : p.dow;
  const inicio = sumarDias(p.key, -diasAtras);
  const fin = sumarDias(inicio, 7);
  return {
    inicio,
    fin,
    desdeFilas: sumarDias(inicio, 1),
    hastaFilas: fin,
    abreMs: Date.parse(`${inicio}T20:01:00-04:00`),
    cierraMs: Date.parse(`${fin}T20:00:00-04:00`),
  };
}

/**
 * Domingo de CIERRE de la semana lun→dom que contiene a `key`
 * (si `key` ya es domingo, él mismo). Es la clave de semana en podio_semanal.
 */
export function domingoCierreDe(key: string): string {
  const dow = dowDe(key); // 0=domingo … 6=sábado
  return sumarDias(key, (7 - dow) % 7);
}

/** Lunes (primera fila) de la semana que cierra el domingo `cierre`. */
export function lunesDeCierre(cierre: string): string {
  return sumarDias(cierre, -6);
}

/** Nombre comparable: sin acentos, sin espacios dobles, minúsculas. */
export function normalizarNombre(nombre: string): string {
  return (nombre || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

import { EquipoMember } from "../types";
import { nombreVisible } from "./nombre";

/**
 * Deduplica miembros por nombre visible (canónico tras alias) o email.
 * Si hay dos entradas para la misma persona (ej. alias en la BD),
 * conserva la que tenga el nombre visible canónico (el que coincide con un alias).
 */
export function deduplicateMembers(members: EquipoMember[]): EquipoMember[] {
  const porNombreVisible = new Map<string, EquipoMember>();
  const porEmail = new Map<string, EquipoMember>();

  for (const m of members) {
    const visibleNombre = nombreVisible(m.nombre);
    const normVisible = normalizarNombre(visibleNombre);
    const email = String(m.email || "").trim().toLowerCase();

    // Si ya existe por nombre visible normalizado, decidir cuál mantener
    const existenteNombre = porNombreVisible.get(normVisible);
    if (existenteNombre) {
      const actualVisible = visibleNombre;
      const existenteVisible = nombreVisible(existenteNombre.nombre);
      // Preferir el que tenga nombre visible canónico (distinto del crudo)
      // o el que tenga email si el otro no
      const actualEsCanonico = actualVisible !== m.nombre.trim();
      const existenteEsCanonico = existenteVisible !== existenteNombre.nombre.trim();
      const actualTieneEmail = !!email;
      const existenteTieneEmail = !!String(existenteNombre.email || "").trim();

      if (
        (actualEsCanonico && !existenteEsCanonico) ||
        (actualTieneEmail && !existenteTieneEmail)
      ) {
        porNombreVisible.set(normVisible, m);
      }
      // Si ambos son canónicos o ambos no, mantener el primero
    } else {
      porNombreVisible.set(normVisible, m);
    }

    // También indexar por email si existe
    if (email) {
      const existenteEmail = porEmail.get(email);
      if (!existenteEmail) {
        porEmail.set(email, m);
      }
    }
  }

  // Unir los dos mapas, priorizando coincidencias por email
  const vistos = new Set<string>();
  const resultado: EquipoMember[] = [];

  // Primero los que tienen email único
  for (const m of porEmail.values()) {
    const norm = normalizarNombre(nombreVisible(m.nombre));
    if (!vistos.has(norm)) {
      vistos.add(norm);
      resultado.push(m);
    }
  }

  // Luego los que solo tienen nombre
  for (const m of porNombreVisible.values()) {
    const norm = normalizarNombre(nombreVisible(m.nombre));
    if (!vistos.has(norm)) {
      vistos.add(norm);
      resultado.push(m);
    }
  }

  return resultado;
}
