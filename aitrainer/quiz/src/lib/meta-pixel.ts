/**
 * Meta Pixel — cuenta ByPSolutions (ID 1759633331739589).
 * El script base se inyecta en src/app/layout.tsx con next/script;
 * este módulo solo expone helpers seguros para disparar eventos.
 */

/** ID del píxel de la cuenta ByPSolutions. */
export const META_PIXEL_ID = "1759633331739589";

/** Valores por defecto del lead según el tier evaluado (USD). */
export const LEAD_VALUES = {
  tier1: 50,
  tier2_pendiente: 75,
  tier2_verificado: 100,
} as const;

export type LeadTier = keyof typeof LEAD_VALUES;

export function leadValueForTier(tier: string | null | undefined): number {
  if (tier === "tier2_verificado") return LEAD_VALUES.tier2_verificado;
  if (tier === "tier2_pendiente") return LEAD_VALUES.tier2_pendiente;
  return LEAD_VALUES.tier1;
}

declare global {
  interface Window {
    /** fbq lo define el snippet del Meta Pixel (layout.tsx). */
    fbq?: (...args: unknown[]) => void;
  }
}

interface PixelOptions {
  eventID?: string;
}

/** Dispara un evento al Meta Pixel. No-op si el píxel aún no cargó o en SSR. */
export function trackPixel(
  event: string,
  params?: Record<string, unknown>,
  options?: PixelOptions,
) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  try {
    window.fbq("track", event, params ?? {}, options);
  } catch {
    /* nunca romper el flujo del usuario por un error de tracking */
  }
}

/** Dispara un evento personalizado al Meta Pixel. */
export function trackCustomPixel(
  event: string,
  params?: Record<string, unknown>,
  options?: PixelOptions,
) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  try {
    window.fbq("trackCustom", event, params ?? {}, options);
  } catch {
    /* nunca romper el flujo del usuario por un error de tracking */
  }
}

export interface CapiEventInput {
  leadId: string | null;
  eventName: "Lead" | "CompleteRegistration";
  eventId: string;
  eventSourceUrl?: string;
}

/**
 * Envía el evento a la Pages Function que habla con Meta Conversions API.
 * Fire-and-forget: nunca bloquea ni rompe el submit del quiz.
 */
export function sendCapiEvent(input: CapiEventInput): void {
  if (typeof window === "undefined") return;
  if (!input.leadId) return;

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const endpoint = `${basePath}/api/capi-lead`;

  try {
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: input.leadId,
        eventName: input.eventName,
        eventId: input.eventId,
        eventSourceUrl: input.eventSourceUrl ?? window.location.href,
      }),
      keepalive: true,
      cache: "no-store",
    }).catch(() => {});
  } catch {
    /* ignore */
  }
}
