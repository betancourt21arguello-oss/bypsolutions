export interface TroubleshootItem {
  symptom: string;
  meaning: string;
  action: string;
  severity: 'low' | 'medium' | 'high';
}

export const troubleshootItems: TroubleshootItem[] = [
  {
    symptom: '"Esperando Wi-Fi"',
    meaning: 'Sin red; subida pausada. Normal tras un corte de luz.',
    action: 'Reconectar Wi-Fi, app abierta. Se reanuda sola.',
    severity: 'low',
  },
  {
    symptom: 'Subidas congeladas ("subida atascada")',
    meaning: 'Cola detenida o archivo dañado.',
    action: 'Historial de Sesiones → Reiniciar; si persiste → Recuperar; último recurso → Reconstruir.',
    severity: 'medium',
  },
  {
    symptom: 'Grabación se detuvo sola',
    meaning: 'Techo del clip, teléfono boca abajo, o falla silenciosa.',
    action: 'Revisa el indicador cada 30 min; alarma vibratoria de respaldo.',
    severity: 'medium',
  },
  {
    symptom: 'Clip descartado ("demasiado corto / debe durar al menos {{mínimo}}")',
    meaning: 'Bajo el mínimo de la tarea.',
    action: 'Re-graba respetando el mínimo de la ficha.',
    severity: 'low',
  },
  {
    symptom: '"Se alcanzó el límite máximo de tiempo"',
    meaning: 'Llegaste al máximo del clip.',
    action: 'Detén y arranca el siguiente clip/tarea.',
    severity: 'low',
  },
  {
    symptom: 'Video oscuro aunque hay luz',
    meaning: 'Procesamiento de cámara (queja recurrente en iOS).',
    action: 'Más luz directa; evita contraluz; reporta si es constante.',
    severity: 'medium',
  },
  {
    symptom: '"Almacenamiento insuficiente"',
    meaning: 'Disco lleno.',
    action: 'Sube por Wi-Fi y libera ≥ 10 GB. Nunca borres la app.',
    severity: 'high',
  },
  {
    symptom: '"No elegible para grabar" / "La grabación no está disponible aquí"',
    meaning: 'Cuenta en revisión o país no habilitado.',
    action: 'No crees otra cuenta; escala a tu organización el mismo día.',
    severity: 'high',
  },
  {
    symptom: '"La cámara externa se desconectó"',
    meaning: 'Cable/cámara suelta.',
    action: 'Reconecta, espera segundos, reinicia la tarea.',
    severity: 'medium',
  },
  {
    symptom: 'Pérdida de minutos sin aviso (69 min reportados)',
    meaning: 'Falla silenciosa de grabación.',
    action: 'Revisión cada 30 min + bitácora; con bitácora, reclama horas.',
    severity: 'high',
  },
  {
    symptom: 'No puedo retirar ganancias (mínimo $100)',
    meaning: 'Regla del programa de pagos.',
    action: 'Confirma el mínimo vigente con tu organización antes de empezar.',
    severity: 'medium',
  },
  {
    symptom: '"Ese código de invitación no es válido o ya no está activo"',
    meaning: 'Código vencido o de otra organización.',
    action: 'Pide un código nuevo por correo corporativo.',
    severity: 'high',
  },
  {
    symptom: '"No se pudo crear la cuenta"',
    meaning: 'Correo no coincide con el asignado.',
    action: 'Revisa que el correo sea exactamente el que recibió la empresa.',
    severity: 'high',
  },
  {
    symptom: '"No se pudo verificar tu ubicación"',
    meaning: 'País no habilitado o GPS apagado.',
    action: 'Habilita ubicación precisa; si persiste, escala a tu organización.',
    severity: 'high',
  },
];

export const faqItems = [
  {
    question: '¿Quién me paga y cómo?',
    answer: 'Como Colaborador Empresarial (empleado que graba en su trabajo), Baker Data paga a tu empleador y tu empleador te paga a ti. Como Colaborador Individual, la app paga una base por entrega más bonos de aceptación y "niveles de tarea". En ambos casos, confirma tarifa, periodicidad y mínimo de retiro con tu organización.',
  },
  {
    question: '¿Cuál es el máximo de minutos por tarea?',
    answer: 'No hay uno universal: cada ficha de tarea muestra su rango (ejemplo: mínimo 1 minuto, máximo 30). Tu organización puede fijar metas por persona ("Meta de Recolección"). Lee siempre la ficha antes de empezar.',
  },
  {
    question: '¿Puedo grabar 8 horas seguidas?',
    answer: 'Como jornada sí, pero serán varios clips: el tope por grabación es corto. Encadena tareas dentro de su rango y verifica Pending al final. Incluye descansos obligatorios sin cámara.',
  },
  {
    question: '¿Se sube solo o tengo que hacer algo?',
    answer: 'Necesitas Wi-Fi y la app abierta. En el Historial de Sesiones verás: Pendiente → Subiendo → Sincronizado ✓. Mientras diga "Esperando Wi-Fi" no cierres la app. La subida por datos móviles está desactivada por defecto.',
  },
  {
    question: '¿Qué NO debo grabar jamás?',
    answer: 'Los 6 DON\'T: personas sin consentimiento, niños, pantallas y contraseñas, correo y documentos, placas de autos, tarjetas e identificaciones. Además, todo lo que tu organización marque como zona sensible.',
  },
  {
    question: '¿Me evalúan con esto?',
    answer: 'Los términos de Baker Data prohíben expresamente usar el material para evaluar desempeño laboral. El Score de la app mide calidad técnica del video, no tu rendimiento como trabajador.',
  },
  {
    question: '¿Necesito la cámara externa?',
    answer: 'Depende de tu organización. Si la exigen, la grabación se bloquea sin ella. Si no, el teléfono con mount basta.',
  },
  {
    question: '¿Puedo usar datos móviles para subir?',
    answer: 'Por defecto NO. Hay una opción en Ajustes ("Permitir subidas con datos móviles") pero consume muchos datos. Recomendación: siempre Wi-Fi.',
  },
  {
    question: '¿Qué pasa si alguien se niega a salir en cámara?',
    answer: 'Respetas su decisión inmediatamente. Dejas de grabar o cambias de área. El consentimiento es obligatorio y el veto es absoluto.',
  },
  {
    question: '¿El material es mío?',
    answer: 'No. Los videos ya subidos son propiedad de la compañía según los términos de uso. Incluso si borras tu cuenta, el material subido permanece.',
  },
  {
    question: '¿Puedo grabar en la noche?',
    answer: 'Sí, siempre que haya suficiente luz artificial. Los videos oscuros pueden ser rechazados. Usa lámparas adicionales y verifica con Video Preview antes de cada sesión. No hay restricción de horario en la app.',
  },
  {
    question: '¿Hay un momento tope del día para entregar las actividades?',
    answer: 'La app no tiene un cierre diario. Sin embargo, se recomienda subir todo el mismo día por Wi-Fi para que tu Pending sea 0 al acostarte. Esto evita acumulación y riesgo de pérdida de datos.',
  },
];
