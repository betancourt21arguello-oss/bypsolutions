import type { ComercioRow, Periodo } from "./comercios";
import { round2 } from "./comercios";

export interface Cifras {
  dias: number;
  horas: number;
  horasAprobadas: number;
  horasRechazadas: number;
  horasEspera: number;
  produccionUltimos3: number;
  ultimos3: { fecha: string; horas: number; aprobadas: number }[];
  resumen: { personas: number; horas: number; horasAprobadas: number; horasRechazadas: number; horasEspera: number } | null;
  equipo: { nombre: string; horasAprobadas: number; horasRechazadas: number; horasEspera: number; ajusteManualMinutos: number; horasTotales: number }[];
}

/** YYYY-MM-DD en hora local. */
export const dia = (d: Date | string | number): string => {
  const x = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(x.getTime())) return "";
  return (
    x.getFullYear() +
    "-" +
    String(x.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(x.getDate()).padStart(2, "0")
  );
};

/** YYYY-MM de una fecha. */
export const mesClave = (d: Date | string | number): string => dia(d).slice(0, 7);

/** 'septiembre de 2026' a partir de '2026-09'. */
export function mesNombre(clave: string): string {
  const [y, m] = clave.split("-");
  const NOM = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  const mi = NOM[Number(m) - 1];
  return mi ? `${mi} de ${y}` : clave;
}

/**
 * Opciones del selector, en el mismo orden que usa el panel de EmpowerLink
 * (funciones epxPeriodos/epxFiltra de app.empowerlinkbpo.com/app):
 * "Este mes", luego cada mes con datos de mayor a menor, y al final
 * "Ultimos 60 dias" y "Todo el periodo".
 */
export function periodos(diarios: ComercioRow[]): Periodo[] {
  const vistos = new Set<string>();
  for (const f of diarios) {
    if (f.horas_del_dia <= 0) continue;
    const k = mesClave(f.fecha || "");
    if (k) vistos.add(k);
  }
  const hoy = mesClave(new Date());
  const out: Periodo[] = [{ v: "mes", t: "Este mes" }];
  for (const k of [...vistos].sort().reverse()) {
    if (k !== hoy) out.push({ v: k, t: mesNombre(k) });
  }
  out.push({ v: "60d", t: "Ultimos 60 dias" });
  out.push({ v: "todo", t: "Todo el periodo" });
  return out;
}

/** Filtra las filas al periodo elegido. */
export function filtra(diarios: ComercioRow[], per: string): ComercioRow[] {
  if (per === "todo") return [...diarios];
  if (per === "60d") {
    const lim = new Date();
    lim.setHours(0, 0, 0, 0);
    lim.setDate(lim.getDate() - 59);
    const limK = dia(lim);
    return diarios.filter((f) => (f.fecha || "") >= limK);
  }
  const clave = per === "mes" ? mesClave(new Date()) : per;
  return diarios.filter((f) => mesClave(f.fecha || "") === clave);
}

/** Agrega las filas del periodo. */
export function cifras(rows: ComercioRow[], per: string): Cifras {
  const sel = filtra(rows, per);
  const diarios = sel.filter((f) => f.vista === "directo");

  const porDia = new Map<string, { horas: number; aprobadas: number }>();
  for (const f of diarios) {
    const k = (f.fecha || "").slice(0, 10);
    if (!k) continue;
    const prev = porDia.get(k) || { horas: 0, aprobadas: 0 };
    if (f.medida === "prod") {
      porDia.set(k, { horas: prev.horas + f.horas_del_dia, aprobadas: prev.aprobadas });
    } else if (f.medida === "apr") {
      porDia.set(k, { horas: prev.horas, aprobadas: Math.max(prev.aprobadas, f.horas_del_dia) });
    }
  }

  const diasOrden = [...porDia.keys()].sort();
  const ultimos3 = diasOrden
    .slice(-3)
    .map((k) => ({ fecha: k, horas: porDia.get(k)!.horas, aprobadas: porDia.get(k)!.aprobadas }))
    .reverse();

  const horas = diasOrden.reduce((s, k) => s + porDia.get(k)!.horas, 0);
  const horasAprobadas = diasOrden.reduce((s, k) => s + porDia.get(k)!.aprobadas, 0);

  const equipoMap = new Map<string, { horasAprobadas: number; horasRechazadas: number }>();
  for (const f of diarios) {
    const prev = equipoMap.get(f.nombre) || { horasAprobadas: 0, horasRechazadas: 0 };
    if (f.medida === "apr") {
      equipoMap.set(f.nombre, { horasAprobadas: prev.horasAprobadas + f.horas_del_dia, horasRechazadas: prev.horasRechazadas });
    }
  }

  const equipo = [...equipoMap.entries()]
    .map(([nombre, v]) => ({
      nombre,
      horasAprobadas: v.horasAprobadas,
      horasRechazadas: v.horasRechazadas,
      horasEspera: 0,
      ajusteManualMinutos: 0,
      horasTotales: round2(v.horasAprobadas),
    }))
    .sort((a, b) => b.horasAprobadas - a.horasAprobadas);

  return {
    dias: diasOrden.length,
    horas: round2(horas),
    horasAprobadas: round2(horasAprobadas),
    horasRechazadas: 0,
    horasEspera: 0,
    produccionUltimos3: round2(ultimos3.reduce((s, d) => s + d.horas, 0)),
    ultimos3,
    resumen: null,
    equipo,
  };
}

export const round2Local = (x: number): number => Math.round(x * 100) / 100;

export function monto(horasAprobadas: number): number {
  return round2Local(horasAprobadas * 3);
}
