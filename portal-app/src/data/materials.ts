export interface MaterialItem {
  id: string;
  title: string;
  description?: string;
  url?: string;
  fileUrl?: string;
  type: 'link' | 'file' | 'text';
  shareText?: string;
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
        id: 'flyer-1',
        title: 'Flyer principal ByP Solutions',
        description: 'Flyer oficial para compartir con candidatos',
        fileUrl: '/materials/flyer-bypsolutions.pdf',
        type: 'file',
        shareText: 'Te comparto el flyer principal de ByP Solutions para postularte.',
      },
      {
        id: 'flyer-2',
        title: 'Flyer oportunidades laborales',
        description: 'Material específico para vacantes',
        fileUrl: '/materials/flyer-vacantes.pdf',
        type: 'file',
        shareText: 'Te comparto info de las oportunidades laborales disponibles.',
      },
      {
        id: 'afiche-hogar',
        title: 'Afiche modo hogar',
        description: 'Material gráfico para difusión modo hogar',
        fileUrl: '/materials/poste.png',
        type: 'file',
        shareText: 'Te comparto el afiche modo hogar de ByP Solutions.',
      },
      {
        id: 'afiche-comercios',
        title: 'Afiche comercios: lista de actividades',
        description: 'Material gráfico para difusión comercios',
        fileUrl: '/materials/comerciales.png',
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
        fileUrl: '/materials/comerciales.mp4',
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
        url: 'https://bypsolutionsbpo.com/aitrainer/reclutador/clientes-comerciales',
        type: 'link',
      },
    ],
  },
];
