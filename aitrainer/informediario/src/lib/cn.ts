import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Une clases de Tailwind resolviendo conflictos (misma firma que en el podio). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
