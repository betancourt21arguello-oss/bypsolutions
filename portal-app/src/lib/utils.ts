import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Mensaje legible de un error. Los errores de supabase-js (PostgrestError) son
 * objetos planos, no instancias de Error: con `instanceof` se perdia el motivo.
 */
export function mensajeDeError(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null | undefined)?.message
  return typeof message === 'string' && message.trim() ? `${fallback}: ${message}` : fallback
}
