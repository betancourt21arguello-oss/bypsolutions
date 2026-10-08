import { claveCaracas, sumarDias, ventanaSemana, normalizarNombre } from './racha';

export interface MiembroConHoras {
  nombre: string;
  horasAprobadas: string | null;
}

export interface DiaActivacion {
  nombre: string;
  fecha: string;
  horasDelDia: number;
  horasAprobadasDia: number | null;
}

export interface ActivacionMiembro {
  nombre: string;
  horasUltimos3Dias: number;
  horasUltimos7Dias: number;
  horasHoy: number;
  horasSemanaActual: number;
  deberiaSerActivo: boolean;
  deberiaSerInactivo: boolean;
  estadoSugerido: string | null;
  headmountSugerido: boolean;
  razon: string;
}

export interface ResumenActivacion {
  cambios: ActivacionMiembro[];
  activados: number;
  inactivados: number;
  sinCambios: number;
}

export function claveCaracasHoy(): string {
  return claveCaracas(new Date());
}

export function computeActivacion(
  miembros: MiembroConHoras[],
  filas: DiaActivacion[],
  ahora: Date = new Date()
): ActivacionMiembro[] {
  const hoy = claveCaracas(ahora);
  const semana = ventanaSemana(ahora);
  const hace7 = sumarDias(hoy, -6);
  const hace3 = sumarDias(hoy, -2);
  const hace14 = sumarDias(hoy, -13);

  const porNombre = new Map<string, DiaActivacion[]>();
  for (const f of filas) {
    const key = normalizarNombre(f.nombre);
    if (!porNombre.has(key)) porNombre.set(key, []);
    porNombre.get(key)!.push(f);
  }

  return miembros.map(m => {
    const key = normalizarNombre(m.nombre);
    const dias = porNombre.get(key) || [];

    const diasUltimos7 = dias.filter(d => d.fecha >= hace7 && d.fecha <= hoy);
    const diasUltimos3 = dias.filter(d => d.fecha >= hace3 && d.fecha <= hoy);
    const diasSemana = dias.filter(d => d.fecha >= semana.inicio && d.fecha <= semana.fin);
    const diasUltimos14 = dias.filter(d => d.fecha >= hace14 && d.fecha <= hoy);

    const horasDeDia = (d: DiaActivacion): number => d.horasAprobadasDia ?? d.horasDelDia;

    const horasHoy = dias.find(d => d.fecha === hoy) ? horasDeDia(dias.find(d => d.fecha === hoy)!) : 0;
    const horasSemanaActual = diasSemana.reduce((s, d) => s + horasDeDia(d), 0);
    const horasUltimos3Dias = diasUltimos3.reduce((s, d) => s + horasDeDia(d), 0);
    const horasUltimos7Dias = diasUltimos7.reduce((s, d) => s + horasDeDia(d), 0);

    const horasAprobadasNum = parseFloat(m.horasAprobadas || '0') || 0;
    const tieneHistorial = diasUltimos14.length > 0 || horasAprobadasNum > 0;
    const deberiaSerActivo = horasUltimos3Dias > 0 || horasHoy > 0 || horasSemanaActual > 0;
    const deberiaSerInactivo = horasUltimos7Dias === 0 && tieneHistorial;

    let estadoSugerido: string | null = null;
    let headmountSugerido = false;
    let razon = '';

    if (deberiaSerActivo) {
      estadoSugerido = 'activo';
      headmountSugerido = true;
      if (horasUltimos3Dias > 0) {
        razon = `Tiene ${horasUltimos3Dias.toFixed(1)}h aprobadas en los últimos 3 días`;
      } else if (horasHoy > 0) {
        razon = `Tiene ${horasHoy.toFixed(1)}h hoy`;
      } else {
        razon = `Tiene ${horasSemanaActual.toFixed(1)}h esta semana`;
      }
    } else if (deberiaSerInactivo) {
      estadoSugerido = 'debe entregar headmount';
      headmountSugerido = false;
      razon = 'Sin horas aprobadas en los últimos 7 días';
    }

    return {
      nombre: m.nombre,
      horasUltimos3Dias,
      horasUltimos7Dias,
      horasHoy,
      horasSemanaActual,
      deberiaSerActivo,
      deberiaSerInactivo,
      estadoSugerido,
      headmountSugerido,
      razon,
    };
  });
}

export function resumenActivacion(activaciones: ActivacionMiembro[]): ResumenActivacion {
  const cambios = activaciones.filter(a => a.estadoSugerido !== null);
  const activados = cambios.filter(a => a.estadoSugerido === 'activo').length;
  const inactivados = cambios.filter(a => a.estadoSugerido === 'debe entregar headmount').length;
  return {
    cambios,
    activados,
    inactivados,
    sinCambios: activaciones.length - cambios.length,
  };
}
