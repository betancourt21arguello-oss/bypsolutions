export interface MaterialItem {
  id: string;
  title: string;
  description?: string;
  url?: string;
  fileUrl?: string;
  type: 'link' | 'file' | 'text';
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
      },
      {
        id: 'flyer-2',
        title: 'Flyer oportunidades laborales',
        description: 'Material específico para vacantes',
        fileUrl: '/materials/flyer-vacantes.pdf',
        type: 'file',
      },
      {
        id: 'afiche-hogar',
        title: 'Afiche modo hogar',
        description: 'Material gráfico para difusión modo hogar',
        fileUrl: '/materials/poste.png',
        type: 'file',
      },
      {
        id: 'afiche-comercios',
        title: 'Afiche comercios: lista de actividades',
        description: 'Material gráfico para difusión comercios',
        fileUrl: '/materials/comerciales.png',
        type: 'file',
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
      },
      {
        id: 'copy-2',
        title: 'Descripción corta del programa',
        description: 'Párrafo para redes sociales o grupos',
        type: 'text',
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
        title: 'Página oficial ByP Solutions',
        url: 'https://bypsolutionsbpo.com',
        type: 'link',
      },
      {
        id: 'link-2',
        title: 'Formulario de registro de candidatos',
        url: 'https://bypsolutionsbpo.com/register',
        type: 'link',
      },
      {
        id: 'link-3',
        title: 'Grupo de WhatsApp de reclutadores',
        url: 'https://chat.whatsapp.com/example',
        type: 'link',
      },
      {
        id: 'link-4',
        title: 'Descripción del empleo (Agentes)',
        url: 'https://bypsolutionsbpo.com/aitrainer/',
        type: 'link',
      },
      {
        id: 'link-5',
        title: 'Manual de reclutador',
        url: 'https://bypsolutionsbpo.com/aitrainer/reclutador/',
        type: 'link',
      },
      {
        id: 'link-6',
        title: 'Brief informativo, clientes comerciales',
        url: 'https://bypsolutionsbpo.com/aitrainer/reclutador/clientes-comerciales',
        type: 'link',
      },
    ],
  },
];
