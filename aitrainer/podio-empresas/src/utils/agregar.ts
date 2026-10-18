import { ComercioRow, ComercioAgregado, ComercioPersona } from "../types";
import { TARIFA_EMPRESA } from "../supabase";

export function agregarPorEmpresa(
  filas: ComercioRow[],
  empresaFiltro?: string
): ComercioAgregado[] {
  const porEmpresa = new Map<string, ComercioRow[]>();

  for (const fila of filas) {
    const key = fila.empresa;
    if (!porEmpresa.has(key)) porEmpresa.set(key, []);
    porEmpresa.get(key)!.push(fila);
  }

  const resultados: ComercioAgregado[] = [];

  for (const [empresa, filasEmp] of porEmpresa) {
    if (empresaFiltro && empresa !== empresaFiltro) continue;

    const personasMap = new Map<string, { horas: number; filas: ComercioRow[] }>();
    let ultimaFecha = "";

    for (const f of filasEmp) {
      if (f.fecha > ultimaFecha) ultimaFecha = f.fecha;

      const existente = personasMap.get(f.nombre);
      if (existente) {
        existente.horas += f.horas_del_dia;
        existente.filas.push(f);
      } else {
        personasMap.set(f.nombre, { horas: f.horas_del_dia, filas: [f] });
      }
    }

    const personas: ComercioPersona[] = [];
    let totalHoras = 0;
    let mejorNombre: string | null = null;
    let mejorHoras = 0;

    for (const [nombre, datos] of personasMap) {
      personas.push({
        nombre,
        horas: datos.horas,
        horasPorDia: datos.filas[0]?.horas_por_dia ?? null,
        frenteAlResto: datos.filas[0]?.frente_al_resto ?? null,
        clasificacion: datos.filas[0]?.clasificacion ?? null,
      });
      totalHoras += datos.horas;
      if (datos.horas > mejorHoras) {
        mejorHoras = datos.horas;
        mejorNombre = nombre;
      }
    }

    personas.sort((a, b) => b.horas - a.horas);

    const sparklineMap = new Map<string, number>();
    for (const f of filasEmp) {
      const prev = sparklineMap.get(f.fecha) ?? 0;
      sparklineMap.set(f.fecha, prev + f.horas_del_dia);
    }
    const sparkline = Array.from(sparklineMap.entries())
      .map(([fecha, horas]) => ({ fecha, horas }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    const totalPersonas = personas.length;
    const promedioHorasPorPersona =
      totalPersonas > 0 ? totalHoras / totalPersonas : 0;
    const totalPago = totalHoras * TARIFA_EMPRESA;

    resultados.push({
      empresa,
      totalPersonas,
      totalHoras,
      promedioHorasPorPersona,
      totalPago,
      mejorPersona: mejorNombre,
      mejorHoras,
      ultimaFecha,
      sparkline,
      personas,
    });
  }

  resultados.sort((a, b) => b.totalHoras - a.totalHoras);
  return resultados;
}

export function formatearMoneda(valor: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

export function formatearHoras(valor: number): string {
  return valor.toFixed(1) + " h";
}

export function inicialesNombre(nombre: string): string {
  const parts = nombre.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0]?.toUpperCase() ?? "";
  return (parts[0].charAt(0) + parts[1]?.charAt(0)).toUpperCase();
}

/**
 * Agrupa filas de podio_comercios por PERSONA (nombre).
 * Devuelve las personas ordenadas por horas totales desc, con sparkline individual
 * de los ultimos 14 dias. Se usa porque la columna empresa suele estar null
 * (el scraper guarda empresa concatenada dentro de nombre).
 */
export interface PersonaAgregada {
  nombre: string;
  horas: number;
  horasPorDia?: string | null;
  frenteAlResto?: string | null;
  clasificacion?: string | null;
  ultimaFecha: string;
  sparkline: { fecha: string; horas: number }[];
  /** Minutos de ajuste manual del mes actual (zona Caracas). Default 0. */
  ajusteManualMinutos: number;
  /** Horas del scraper + ajusteManualMinutos/60. Es lo que se paga. */
  horasPagadas: number;
  pago: number;
  promedioDia: number;
}

export function agregarPorPersona(
  filas: ComercioRow[],
  ajustesMinutos: Map<string, number> = new Map()
): PersonaAgregada[] {
  const porPersona = new Map<string, { horas: number; filas: ComercioRow[] }>();
  let ultimaFecha = "";

  for (const f of filas) {
    if (f.fecha > ultimaFecha) ultimaFecha = f.fecha;

    const existente = porPersona.get(f.nombre);
    if (existente) {
      existente.horas += f.horas_del_dia;
      existente.filas.push(f);
    } else {
      porPersona.set(f.nombre, { horas: f.horas_del_dia, filas: [f] });
    }
  }

  const resultados: PersonaAgregada[] = [];

  for (const [nombre, datos] of porPersona) {
    const sparklineMap = new Map<string, number>();
    for (const f of datos.filas) {
      const prev = sparklineMap.get(f.fecha) ?? 0;
      sparklineMap.set(f.fecha, prev + f.horas_del_dia);
    }
    const sparkline = Array.from(sparklineMap.entries())
      .map(([fecha, horas]) => ({ fecha, horas }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    const horas = datos.horas;
    const ajusteMinutos = ajustesMinutos.get(nombre) ?? 0;
    const horasPagadas = horas + ajusteMinutos / 60;
    const pago = horasPagadas * TARIFA_EMPRESA;
    const promedioDia = horas / 14;

    resultados.push({
      nombre,
      horas,
      horasPorDia: datos.filas[0]?.horas_por_dia ?? null,
      frenteAlResto: datos.filas[0]?.frente_al_resto ?? null,
      clasificacion: datos.filas[0]?.clasificacion ?? null,
      ultimaFecha,
      sparkline,
      ajusteManualMinutos: ajusteMinutos,
      horasPagadas,
      pago,
      promedioDia,
    });
  }

  resultados.sort((a, b) => b.horas - a.horas);
  return resultados;
}
