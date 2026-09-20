/**
 * Meta Pixel — cuenta ByPSolutions (ID 1759633331739589).
 * El script base se inyecta en src/app/layout.tsx con next/script;
 * este módulo solo expone un helper seguro para disparar eventos.
 */

/** ID del píxel de la cuenta ByPSolutions. */
export const META_PIXEL_ID = "1759633331739589";

declare global {
  interface Window {
    /** fbq lo define el snippet del Meta Pixel (layout.tsx). */
    fbq?: (...args: unknown[]) => void;
  }
}

/** Dispara un evento al Meta Pixel. No-op si el píxel aún no cargó o en SSR. */
export function trackPixel(event: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  try {
    window.fbq("track", event, params ?? {});
  } catch {
    /* nunca romper el flujo del usuario por un error de tracking */
  }
}

/** Dispara un evento personalizado al Meta Pixel. */
export function trackCustomPixel(event: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  try {
    window.fbq("trackCustom", event, params ?? {});
  } catch {
    /* nunca romper el flujo del usuario por un error de tracking */
  }
}
