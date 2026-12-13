import { claveCaracas, sumarDias, ventanaSemana, normalizarNombre } from './racha';
import { estadoPorActividadCrudo, type ActividadAgente } from './actividad';

export interface MiembroConHoras {
  nombre: string;
  horasAprobadas: string | null;
  /** Estado guardado en la BD: evita sugerir cambios que ya están aplicados. */
  estado?: string | null;
}

export interface DiaActivacion {
  nombre: string;
  fecha: string;
  horasDelDia: number;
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
  ahora: Date = new Date(),
  actividad?: Map<string, ActividadAgente>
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

    const horasDeDia = (d: DiaActivacion): number => d.horasDelDia;

    const horasHoy = dias.find(d => d.fecha === hoy) ? horasDeDia(dias.find(d => d.fecha === hoy)!) : 0;
    const horasSemanaActual = diasSemana.reduce((s, d) => s + horasDeDia(d), 0);
    const horasUltimos3Dias = diasUltimos3.reduce((s, d) => s + horasDeDia(d), 0);
    const horasUltimos7Dias = diasUltimos7.reduce((s, d) => s + horasDeDia(d), 0);

    const horasAprobadasNum = parseFloat(m.horasAprobadas || '0') || 0;
    const tieneHistorial = diasUltimos14.some(d => horasDeDia(d) > 0) || horasAprobadasNum > 0;
    const deberiaSerActivo = horasHoy > 0 || horasUltimos7Dias >= 3;
    const deberiaSerInactivo = horasUltimos7Dias === 0 && tieneHistorial;

    let estadoSugerido: string | null = null;
    let headmountSugerido = false;
    let razon = '';

    const act = actividad?.get(key);
    const guardado = m.estado ?? null;

    if (act && act.filas15 > 0) {
      // Con cobertura de Minute mandan las reglas de actividad: ≥1 min/7d →
      // activo; 0 min/15d → inactivo. Se usa la variante "cruda" (sin el
      // respeto al guardado activo) porque esta es la herramienta masiva con
      // la que el supervisor puede pasar un "activo" idle a "inactivo".
      const porActividad = estadoPorActividadCrudo(act);
      if (porActividad && porActividad !== guardado) {
        estadoSugerido = porActividad;
        headmountSugerido = porActividad === 'activo';
        razon = porActividad === 'activo'
          ? `${act.minutos7} min en los últimos 7 días en Minute`
          : '0 minutos en los últimos 15 días en Minute';
      }
    } else if (deberiaSerActivo && guardado !== 'activo') {
      // Sin cobertura de Minute: regla histórica por horas del podio.
      estadoSugerido = 'activo';
      headmountSugerido = true;
      razon = horasHoy > 0
        ? `Produjo ${horasHoy.toFixed(1)}h hoy`
        : `Tiene ${horasUltimos7Dias.toFixed(1)}h producidas en los últimos 7 días`;
    } else if (deberiaSerInactivo && guardado !== 'inactivo') {
      estadoSugerido = 'inactivo';
      headmountSugerido = false;
      razon = 'Sin horas producidas en los últimos 7 días';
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
  const inactivados = cambios.filter(a => a.estadoSugerido === 'inactivo').length;
  return {
    cambios,
    activados,
    inactivados,
    sinCambios: activaciones.length - cambios.length,
  };
}
