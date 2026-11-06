import { ShieldCheck, BarChart3, Zap, Cpu } from 'lucide-react';

export interface ServicePackage {
  title: string;
  price: number;
  subtitle: string;
  features: string[];
  savings?: string;
  isPopular?: boolean;
}

export const packages: ServicePackage[] = [
  {
    title: "1 SDR Senior",
    price: 800,
    subtitle: "Bilingüe (C1/C2)",
    features: [
      "40 Horas / Semana",
      "Lunes a Viernes",
      "Soporte Directo ByP",
      "Gestión de Objeciones"
    ]
  },
  {
    title: "Bundle 5 SDRs",
    price: 3750,
    subtitle: "Gestión de Equipos",
    isPopular: true,
    features: [
      "1 Supervisor GRATIS ($900 value)",
      "KPIs Semanales",
      "Seguimiento en Dashboard",
      "Ahorro Mensual Directo"
    ],
    savings: "Incluye Supervisor de $900 sin costo"
  },
  {
    title: "Bundle 10 SDRs",
    price: 7200,
    subtitle: "Escalabilidad Inmediata",
    features: [
      "2 Supervisores GRATIS ($1,800 value)",
      "Operación Dedicada",
      "Reportes Avanzados",
      "Soporte Estratégico"
    ],
    savings: "Incluye 2 Supervisores de $900 c/u"
  }
];

export const valueProps = [
  {
    icon: ShieldCheck,
    title: "Garantía de Reemplazo",
    description: "Política de reemplazo inmediato de agentes para asegurar la continuidad de su operación sin interrupciones."
  },
  {
    icon: BarChart3,
    title: "Dashboard de Control",
    description: "Seguimiento en tiempo real de actividades y horas mediante dashboard dedicado para transparencia total."
  },
  {
    icon: Zap,
    title: "Agentes Calificados",
    description: "Talento con experiencia comprobada en ventas consultivas, cierre estratégico y manejo de leads complejos."
  },
  {
    icon: Cpu,
    title: "Infraestructura Pro",
    description: "ByP garantiza equipo de alta gama, internet de alta velocidad y respaldo de energía eléctrica (UPS)."
  }
];
