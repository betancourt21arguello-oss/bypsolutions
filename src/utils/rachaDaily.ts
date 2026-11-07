export interface SemanaRacha {
  semana: number;
  horas: number;
  meta: number;
  cumple: boolean;
  evaluable: boolean;
  pendienteAprobacion?: number;
}

export interface RachaDiaria {
  verdes: number;
  semanas: SemanaRacha[];
  rachaActual: number;
  rachaMaxima: number;
  enRacha: boolean;
  mensaje: string;
  diasParaProximaVerde: number;
  onTrack: boolean;
  verdesProyectados: number;
  mensajeProyeccion: string;
  semanasRestantesMes: number;
  semanaActual: number;
  horasSemanaActual: number;
  metaSemanal: number;
  cumpliraSemanaActual: boolean;
}

export interface ProyeccionVerdes {
  onTrack: boolean;
  verdesProyectados: number;
  mensaje: string;
}

const META_SEMANAL = 25;
const VERDES_NECESARIOS = 4;

export function proyectarVerdesMes(
  verdes: number,
  semanaActual: number,
  horasSemanaActual: number,
  semanasRestantesMes: number,
  evaluableSemana: boolean = true,
  cumpleProyectado: boolean = false
): ProyeccionVerdes {
  const semanasCompletadas = semanaActual - 1;
  const semanasPorJugar = semanasRestantesMes;

  let verdesProyectados = verdes;

  if (evaluableSemana && !cumpleProyectado) {
    const horasFaltantes = Math.max(0, META_SEMANAL - horasSemanaActual);
    if (horasFaltantes <= (7 - new Date().getDay()) * 8) {
      verdesProyectados += 1;
    }
  } else if (cumpleProyectado) {
    verdesProyectados += 1;
  }

  const maxPosibles = verdesProyectados + semanasPorJugar;
  const onTrack = maxPosibles >= VERDES_NECESARIOS;

  let mensaje = '';
  if (onTrack) {
    if (verdesProyectados >= VERDES_NECESARIOS) {
      mensaje = '✅ Ya tienes 4+ semanas verdes aseguradas';
    } else {
      const faltan = VERDES_NECESARIOS - verdesProyectados;
      mensaje = `🎯 Vas por buen camino: necesitas ${faltan} semana${faltan > 1 ? 's' : ''} más verde${faltan > 1 ? 's' : ''}`;
    }
  } else {
    const faltan = VERDES_NECESARIOS - maxPosibles;
    mensaje = `⚠️ Fuera de meta: necesitarías ${faltan} semana${faltan > 1 ? 's' : ''} perfecta${faltan > 1 ? 's' : ''} (imposible)`;
  }

  return { onTrack, verdesProyectados: Math.min(maxPosibles, VERDES_NECESARIOS), mensaje };
}

export function computeRachaDaily(
  semanas: SemanaRacha[],
  fechaReferencia: Date = new Date()
): RachaDiaria {
  const verdes = semanas.filter(s => s.cumple).length;
  let rachaActual = 0;
  let rachaMaxima = 0;
  let tempRacha = 0;

  for (const s of semanas) {
    if (s.evaluable) {
      if (s.cumple) {
        tempRacha += 1;
        rachaMaxima = Math.max(rachaMaxima, tempRacha);
      } else {
        tempRacha = 0;
      }
    }
  }

  for (let i = semanas.length - 1; i >= 0; i--) {
    if (semanas[i].evaluable && semanas[i].cumple) {
      rachaActual += 1;
    } else if (semanas[i].evaluable) {
      break;
    }
  }

  const enRacha = rachaActual > 0;

  const semanaActual = Math.ceil(fechaReferencia.getDate() / 7);
  const diaSemana = fechaReferencia.getDay();
  const semanasEnMes = Math.ceil((new Date(fechaReferencia.getFullYear(), fechaReferencia.getMonth() + 1, 0).getDate()) / 7);
  const semanasRestantesMes = Math.max(0, semanasEnMes - semanaActual);

  const currentWeekData = semanas.find(s => s.semana === semanaActual);
  const horasSemanaActual = currentWeekData?.horas ?? 0;
  const evaluableSemana = currentWeekData?.evaluable ?? false;
  const cumpleProyectado = currentWeekData?.cumple ?? false;

  const proyeccion = proyectarVerdesMes(
    verdes,
    semanaActual,
    horasSemanaActual,
    semanasRestantesMes,
    evaluableSemana,
    cumpleProyectado
  );

  let mensaje = '';
  if (enRacha) {
    mensaje = `🔥 Racha de ${rachaActual} semana${rachaActual > 1 ? 's' : ''} verde${rachaActual > 1 ? 's' : ''}!`;
  } else {
    const ultimaVerde = semanas.findLast(s => s.evaluable && s.cumple);
    if (ultimaVerde) {
      mensaje = `Última semana verde: Semana ${ultimaVerde.semana}`;
    } else {
      mensaje = 'Sin semanas verdes aún';
    }
  }

  const diasParaProximaVerde = enRacha ? 0 : (7 - diaSemana) % 7 || 7;

  return {
    verdes,
    semanas,
    rachaActual,
    rachaMaxima,
    enRacha,
    mensaje,
    diasParaProximaVerde,
    onTrack: proyeccion.onTrack,
    verdesProyectados: proyeccion.verdesProyectados,
    mensajeProyeccion: proyeccion.mensaje,
    semanasRestantesMes,
    semanaActual,
    horasSemanaActual,
    metaSemanal: META_SEMANAL,
    cumpliraSemanaActual: cumpleProyectado,
  };
}

export function getWeekProgress(horas: number, meta: number = META_SEMANAL): number {
  return Math.min(100, (horas / meta) * 100);
}

export function getCatchUpPlan(horasSemanaActual: number, semanasRestantes: number, verdesActuales: number): string[] {
  const plan: string[] = [];
  const horasFaltantesSemana = Math.max(0, META_SEMANAL - horasSemanaActual);
  
  if (horasFaltantesSemana > 0) {
    plan.push(`Esta semana: ${horasFaltantesSemana}h para ponerse al día`);
  }
  
  const verdesFaltantes = VERDES_NECESARIOS - verdesActuales;
  if (verdesFaltantes > 0) {
    plan.push(`Necesitas ${verdesFaltantes} semana${verdesFaltantes > 1 ? 's' : ''} de 25h cada una`);
  }
  
  return plan;
}