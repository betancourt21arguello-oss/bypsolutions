/**
 * Contenido editable de la landing /aitrainer/inicia.
 * Las cifras de prueba social salen de src/lib/social-proof.generated.json
 * (generado con `node scripts/social-proof.mjs`, misma lógica que el Podio).
 */

import social from "./social-proof.generated.json";

const fmtInt = (n: number) => n.toLocaleString("es-VE");

export const SOCIAL_PROOF = [
  { icon: "💰", value: `$${fmtInt(social.pagadosUsd)}`, label: "pagados" },
  { icon: "🎥", value: fmtInt(social.horasGrabadas), label: "horas grabadas" },
  { icon: "👥", value: fmtInt(social.agentesActivos), label: "agentes activos" },
  { icon: "⭐", value: "4,8/5", label: "valoración de agentes" },
] as const;

export const WHATSAPP_URL = "https://wa.me/584128913842";

export const INCOME_PANEL_EXAMPLES = [
  { image: "panel-nivel-1", width: 459, height: 75, title: "Nivel y progreso", alt: "Indicador de nivel y progreso hacia la meta en el panel" },
  { image: "panel-nivel-2", width: 460, height: 84, title: "Avance del mes", alt: "Otra vista del panel con el nivel y el avance hacia la meta" },
  { image: "horas-aprobadas", width: 431, height: 115, title: "Horas aprobadas", alt: "Panel de ejemplo con 92,7 horas aprobadas en el mes" },
] as const;
