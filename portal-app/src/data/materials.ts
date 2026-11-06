export interface MaterialItem {
  id: string;
  title: string;
  description?: string;
  url?: string;
  fileUrl?: string;
  type: 'link' | 'file' | 'text';
  shareText?: string;
  store?: 'google-play' | 'apple-app-store';
}

export interface MaterialCategory {
  id: string;
  title: string;
  icon: string;
  items: MaterialItem[];
}

export const materials: MaterialCategory[] = [
  {
    id: 'flyers',
    title: 'Flyers y material gráfico',
    icon: '🖼️',
    items: [
      {
        id: 'guia-capacitacion',
        title: 'GUÍA VISUAL DE CAPACITACIÓN',
        description: 'Guía visual para compartir con candidatos',
        url: 'https://app.empowerlinkbpo.com/guia-visual-minute.pdf',
        type: 'link',
      },
      {
        id: 'afiche-hogar',
        title: 'Afiche modo hogar',
        description: 'Material gráfico para difusión modo hogar',
        fileUrl: 'materials/poste.png',
        type: 'file',
        shareText: 'Te comparto el afiche modo hogar de ByP Solutions.',
      },
      {
        id: 'afiche-comercios',
        title: 'Afiche comercios: lista de actividades',
        description: 'Material gráfico para difusión comercios',
        fileUrl: 'materials/comerciales.png',
        type: 'file',
        shareText: 'Te comparto el afiche de comercios y lista de actividades.',
      },
    ],
  },
  {
    id: 'videos',
    title: 'Videos publicitarios',
    icon: '🎥',
    items: [
      {
        id: 'video-comercios',
        title: 'Video publicitario: Comercios',
        description: 'Video para compartir con clientes comerciales',
        fileUrl: 'materials/comerciales.mp4',
        type: 'file',
        shareText: 'Te comparto el video publicitario de ByP Solutions para comercios.',
      },
    ],
  },
  {
    id: 'text-copy',
    title: 'Textos para copiar',
    icon: '📝',
    items: [
      {
        id: 'copy-1',
        title: 'Mensaje de invitación WhatsApp',
        description: 'Texto listo para enviar a candidatos potenciales',
        type: 'text',
        shareText: 'Hola, te invito a conocer ByP Solutions, una excelente oportunidad laboral. ¿Te interesa?',
      },
      {
        id: 'copy-2',
        title: 'Descripción corta del programa',
        description: 'Párrafo para redes sociales o grupos',
        type: 'text',
        shareText: 'ByP Solutions ofrece capacitación pagada, apoyo continuo y oportunidades reales de crecimiento en BPO.',
      },
    ],
  },
  {
    id: 'links',
    title: 'Enlaces útiles',
    icon: '🔗',
    items: [
      {
        id: 'link-1',
        title: 'Descripción del empleo (Agentes)',
        url: 'https://bypsolutionsbpo.com/aitrainer/',
        type: 'link',
      },
      {
        id: 'link-2',
        title: 'Manual de reclutador',
        url: 'https://bypsolutionsbpo.com/aitrainer/reclutador/',
        type: 'link',
      },
      {
        id: 'link-3',
        title: 'Brief informativo, clientes comerciales',
        url: 'https://bypsolutionsbsp.com/aitrainer/reclutador/clientes-comerciales',
        type: 'link',
      },
    ],
  },
  {
    id: 'app-grabacion',
    title: 'App para grabar las tareas',
    icon: '📱',
    items: [
      {
        id: 'minute-data',
        title: 'Minute Data',
        description: 'Disponible en Google Play',
        type: 'link',
        url: 'https://play.google.com/store/apps/details?id=com.bakerdata.minute&pli=1',
        store: 'google-play',
      },
      {
        id: 'minute-data-ios',
        title: 'Minute Data',
        description: 'Disponible en App Store',
        type: 'link',
        url: 'https://apps.apple.com/us/app/minute-data/id6760918280',
        store: 'apple-app-store',
      },
    ],
  },
];
