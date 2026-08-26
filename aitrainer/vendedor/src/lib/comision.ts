export const TARIFAS = {
  B2C_POR_HORA: 0.15,
  B2B_POR_HORA: 0.5,
  META_HORAS_AGENTE: 100,
} as const;

export const ETAPAS = [
  "PROSPECTO",
  "CONTACTADO",
  "CALIFICADO",
  "FICHA ENVIADA",
  "CERRADO",
  "PERDIDO",
] as const;

export type Etapa = (typeof ETAPAS)[number];

export const ETAPA_STYLE: Record<string, string> = {
  PROSPECTO: "border-slate-600 text-slate-300",
  CONTACTADO: "border-sky-500 text-sky-300",
  CALIFICADO: "border-amber-400 text-amber-300",
  "FICHA ENVIADA": "border-violet-400 text-violet-300",
  CERRADO: "border-lime-400 text-lime-300",
  PERDIDO: "border-rose-500 text-rose-300",
};

export const RATIO_B2B_VS_B2C = TARIFAS.B2B_POR_HORA / TARIFAS.B2C_POR_HORA; // 3.33x

export function comisionB2C(horasAprobadas: number) {
  return horasAprobadas * TARIFAS.B2C_POR_HORA;
}

export function comisionB2B(horasAprobadas: number) {
  return horasAprobadas * TARIFAS.B2B_POR_HORA;
}

/** Valor mensual residual de UN agente B2C que cumple meta. */
export function valorAgenteB2C(horas: number = TARIFAS.META_HORAS_AGENTE) {
  return comisionB2C(horas);
}

/** Valor mensual residual de UN negocio B2B con N empleados a X horas. */
export function valorClienteB2B(empleados: number, horasPorEmpleado: number) {
  return comisionB2B(empleados * horasPorEmpleado);
}

/** ¿Cuántos agentes B2C equivalen a un negocio B2B? */
export function equivalenciaB2CdeB2B(empleados: number, horasPorEmpleado: number) {
  const horas = empleados * horasPorEmpleado;
  const b2c = valorAgenteB2C();
  return b2c > 0 ? Math.round((comisionB2B(horas) / b2c) * 10) / 10 : 0;
}

export type EscenarioB2C = {
  agentes: number;
  horasPorAgente: number;
  horasTotales: number;
  comision: number;
};

export function escenarioB2C(agentes: number, horasPorAgente: number): EscenarioB2C {
  const horasTotales = agentes * horasPorAgente;
  return { agentes, horasPorAgente, horasTotales, comision: comisionB2C(horasTotales) };
}

export type EscenarioB2B = {
  negocios: number;
  empleadosPorNegocio: number;
  horasPorEmpleado: number;
  horasTotales: number;
  comision: number;
};

export function escenarioB2B(
  negocios: number,
  empleadosPorNegocio: number,
  horasPorEmpleado: number,
): EscenarioB2B {
  const horasTotales = negocios * empleadosPorNegocio * horasPorEmpleado;
  return {
    negocios,
    empleadosPorNegocio,
    horasPorEmpleado,
    horasTotales,
    comision: comisionB2B(horasTotales),
  };
}

/**
 * Proyección de arranque (mes vencido):
 * el vendedor cobra en el mes siguiente sobre las horas aprobadas del mes cerrado.
 * Semana 1 y 2 producen horas completas del mes; semana 3 y 4 quedan a medias.
 */
export type MesArranque = {
  etiqueta: string;
  agentesActivos: number;
  horasAprobadas: number;
  pago: number;
};

const HORAS_POR_SEMANA = 25; // 100h/mes ≈ 25h/semana reales de producción

/**
 * Mes 1 = mes de siembra. Cada tanda de altas tiene menos semanas de calendario,
 * por eso cobra menos en el primer cheque y TODO en el segundo.
 */
export function proyeccionArranqueB2C(
  altasPorSemana: number,
  tipo: "B2C" | "B2B" = "B2C",
  empleadosPorCliente = 10,
): MesArranque[] {
  const semanasEfectivas = [4, 3, 2, 1];
  const tarifa = tipo === "B2C" ? TARIFAS.B2C_POR_HORA : TARIFAS.B2B_POR_HORA;
  const filas: MesArranque[] = [];
  let acumulados = 0;
  let horasTotales = 0;

  semanasEfectivas.forEach((semanas, i) => {
    const tanda = tipo === "B2C" ? altasPorSemana : Math.max(1, altasPorSemana);
    acumulados += tanda;
    const unidades = tipo === "B2C" ? tanda : tanda * empleadosPorCliente;
    const horas = semanas * HORAS_POR_SEMANA * unidades;
    horasTotales += horas;
    filas.push({
      etiqueta: `Tanda ${i + 1} · ${tanda} ${tipo === "B2C" ? "agentes" : "negocios"}`,
      agentesActivos: acumulados,
      horasAprobadas: Math.round(horas),
      pago: horas * tarifa,
    });
  });

  return [
    ...filas,
    {
      etiqueta: "TOTAL MES 1 (siembra)",
      agentesActivos: acumulados,
      horasAprobadas: Math.round(horasTotales),
      pago: horasTotales * tarifa,
    },
  ];
}

/** Mes 2 en adelante: toda la cartera produce el mes completo. */
export function mesEstable(
  cartera: number,
  tipo: "B2C" | "B2B",
  horasPorUnidad: number = TARIFAS.META_HORAS_AGENTE,
  empleadosPorNegocio: number = 10,
): { unidades: number; horas: number; pago: number } {
  const tarifa = tipo === "B2C" ? TARIFAS.B2C_POR_HORA : TARIFAS.B2B_POR_HORA;
  const unidades = tipo === "B2C" ? cartera : cartera * empleadosPorNegocio;
  const horas = unidades * horasPorUnidad;
  return { unidades, horas, pago: horas * tarifa };
}

export function usd(n: number, decimales = 2) {
  return `$${n.toLocaleString("en-US", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })}`;
}

export function num(n: number) {
  return Math.round(n).toLocaleString("en-US");
}
