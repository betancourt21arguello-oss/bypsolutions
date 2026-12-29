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

export const PAYMENT_PROOF_SLOTS = [1, 2, 3, 4] as const;

export const TESTIMONIAL_SLOTS = [
  { name: "[Nombre]", city: "[Ciudad]", level: "[Nivel]", hours: "[XX] horas este mes" },
  { name: "[Nombre]", city: "[Ciudad]", level: "[Nivel]", hours: "[XX] horas este mes" },
  { name: "[Nombre]", city: "[Ciudad]", level: "[Nivel]", hours: "[XX] horas este mes" },
] as const;
