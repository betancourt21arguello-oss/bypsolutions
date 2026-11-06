import type { AsesorRow, Cifras, Periodo } from "../types";
import { VALOR_HORA } from "../types";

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
export function periodos(diarios: AsesorRow[]): Periodo[] {
  const vistos = new Set<string>();
  for (const f of diarios) {
    if (n(f.horas) <= 0 && n(f.horas_aprobadas) <= 0) continue;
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

/** Filtra las filas 'diario' al periodo elegido. */
export function filtra(diarios: AsesorRow[], per: string): AsesorRow[] {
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

/** Convierte a numero, o 0 si no es numerico. Numeric de Postgres llega texto. */
const n = (v: unknown): number => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

/**
 * Agrega las filas del periodo.
 *
 * `resumen` y `equipo` son el ultimo estado que reporto EmpowerLink: la RPC
 * `empresa_resumen` / `empresa_mi_gente` solo devuelve el mes en curso, asi que
 * no se pueden recalcular por periodo historico. Se toma el snapshot mas
 * reciente cuyo dia caiga dentro del periodo.
 */
export function cifras(rows: AsesorRow[], per: string): Cifras {
  const todas = rows.filter((r) => r.row_type === "diario");
  const sel = filtra(todas, per);

  const porDia = new Map<string, { horas: number; aprobadas: number }>();
  for (const f of sel) {
    const k = (f.fecha || "").slice(0, 10);
    if (!k) continue;
    const prev = porDia.get(k) || { horas: 0, aprobadas: 0 };
    // Varias filas del mismo dia (una por corrida) -> sumar y quedarse con la
    // maxima de aprobadas: la ultima corrida trae el total real del dia.
    porDia.set(k, {
      horas: prev.horas + n(f.horas),
      aprobadas: Math.max(prev.aprobadas, n(f.horas_aprobadas)),
    });
  }

  const diasOrden = [...porDia.keys()].sort();
  const ultimos3 = diasOrden
    .slice(-3)
    .map((k) => ({ fecha: k, horas: porDia.get(k)!.horas, aprobadas: porDia.get(k)!.aprobadas }))
    .reverse();

  const horas = diasOrden.reduce((s, k) => s + porDia.get(k)!.horas, 0);
  const horasAprobadas = diasOrden.reduce((s, k) => s + porDia.get(k)!.aprobadas, 0);

  // Rechazadas / en espera: ultimo snapshot del periodo.
  //
  // `empresa_resumen` solo devuelve el mes en curso del lado de EmpowerLink, asi
  // que la fila 'resumen' mas reciente que caiga DENTRO del periodo es la mejor
  // aproximacion. Si el periodo es un mes ya cerrado puede no existir: se cae a
  // la mas reciente global y la UI lo aclara.
  const resumenRows = rows
    .filter((r) => r.row_type === "resumen" && r.fecha)
    .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""));
  const enPeriodo = resumenRows.filter((r) => {
    const k = mesClave(r.fecha || "");
    if (per === "todo" || per === "60d") return true;
    return k === (per === "mes" ? mesClave(new Date()) : per);
  });
  const ultimoResumen = enPeriodo[0] || null;

  const equipo = rows
    .filter((r) => r.row_type === "persona" && r.nombre)
    .map((r) => {
      const base = n(r.horas_aprobadas);
      const ajusteMin = n(r.ajuste_manual_minutos);
      return {
        nombre: r.nombre!,
        horasAprobadas: base,
        horasRechazadas: n(r.horas_rechazadas),
        horasEspera: n(r.horas_en_espera),
        ajusteManualMinutos: ajusteMin,
        horasTotales: round2(base + ajusteMin / 60),
      };
    })
    .sort((a, b) => b.horasAprobadas - a.horasAprobadas);

  return {
    dias: diasOrden.length,
    horas: round2(horas),
    horasAprobadas: round2(horasAprobadas),
    horasRechazadas: round2(ultimoResumen ? n(ultimoResumen.horas_rechazadas) : 0),
    horasEspera: round2(ultimoResumen ? n(ultimoResumen.horas_en_espera) : 0),
    produccionUltimos3: round2(ultimos3.reduce((s, d) => s + d.horas, 0)),
    ultimos3,
    resumen: ultimoResumen
      ? {
          personas: n(ultimoResumen.personas_total),
          horas: n(ultimoResumen.horas_totales),
          horasAprobadas: n(ultimoResumen.horas_aprobadas),
          horasRechazadas: n(ultimoResumen.horas_rechazadas),
          horasEspera: n(ultimoResumen.horas_en_espera),
        }
      : null,
    equipo,
  };
}

export const round2 = (x: number): number => Math.round(x * 100) / 100;

/**
 * Monto logrado: SOLO las horas aprobadas del periodo x $3 la hora.
 *
 * Las horas rechazadas NO se pagan y quedan fuera de la cuenta (igual que las
 * que siguen en espera del QC: todavia no se sabe si se aprueban).
 *
 * No proyecta: la cifra sube a medida que el QC va approveando.
 */
export function monto(horasAprobadas: number): number {
  return round2(horasAprobadas * VALOR_HORA);
}
