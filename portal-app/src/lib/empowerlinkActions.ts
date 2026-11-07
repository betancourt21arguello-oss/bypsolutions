/**
 * empowerlinkActions.ts
 * ===
 * Actions para interaccionar con EmpowerLink via Cloudflare Functions.
 *
 * Arquitectura:
 *   Admin (credenciales en Cloudflare env) → portal-app → Cloudflare Pages Function → EmpowerLink Supabase
 *
 * Los Cloudflare Functions leen EMPOWER_EMAIL y EMPOWER_PASS (y otros vars)
 * desde las variables de entorno configuradas en Cloudflare.
 *
 * Endpoints:
 *   GET /functions/empowerlink/entregar-headmount?p_participante=<id>
 *   GET /functions/empowerlink/inactivar?p_participante=<id>
 *
 * Configuración requerida en Cloudflare:
 *   - EMPOWER_EMAIL
 *   - EMPOWER_PASS
 *   - EMPOWER_SUPABASE_URL
 *   - EMPOWER_SERVICE_ROLE_KEY
 */

import { supabase } from './supabaseClient';

export type EmpowerlinkActionResult =
  | { type: 'success'; message: string }
  | { type: 'error'; message: string }
  | { type: 'idle' };

/**
 * Estado del load de una acción (por miembro)
 */
export interface ActionState {
  loading: boolean;
  result: EmpowerlinkActionResult;
  lastError: string | null;
}

/**
 * Wrapper para las Cloudflare Functions de EmpowerLink.
 *
 * Los URLs son relativas al deployment de portal-app:
 *   - /functions/empowerlink/entregar-headmount?p_participante=<id>
 *   - /functions/empowerlink/inactivar?p_participante=<id>
 *
 * Las Cloudflare Functions lean sus credenciales (EMPOWER_EMAIL, EMPOWER_PASS, etc.)
 * desde las variables de entorno configuradas en Cloudflare.
 *
 * Si se usan en dev local, se configuran con VITE_EMPOWERLINK_BASE_URL en .env.
 */
export const empowerlinkBaseUrl =
  (import.meta as any)?.env?.VITE_EMPOWERLINK_BASE_URL ||
  (import.meta as any)?.env?.VITE_CLOUDFLARE_PAGES_URL ||
  '';

/** Helper to read the current Supabase access token. */
async function getAdminJwt(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

function buildHeaders(adminJwt: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminJwt) headers.Authorization = `Bearer ${adminJwt}`;
  return headers;
}

/**
 * Llama a la CF Function "entregar-headmount".
 * Ejecuta partner_marca_entregado(p_participante) en EmpowerLink.
 * Las credenciales se toman desde el entorno de Cloudflare.
 */
export async function entregarHeadmount(
  p_participante: string,
  onProgress?: (state: ActionState) => void
): Promise<{ success: boolean; message: string }> {
  const base = empowerlinkBaseUrl || '';
  const url = `${base}/functions/empowerlink/entregar-headmount?p_participante=${encodeURIComponent(p_participante)}`;

  onProgress?.({
    loading: true,
    result: { type: 'idle' },
    lastError: null,
  });

  try {
    const adminJwt = await getAdminJwt();
    const res = await fetch(url, {
      method: 'GET',
      headers: buildHeaders(adminJwt),
      cache: 'no-store',
    });

    if (!res.ok) {
      const errText = await res.text();
      const error: ActionState = {
        loading: false,
        result: { type: 'error', message: `Error HTTP ${res.status}: ${errText}` },
        lastError: errText,
      };
      onProgress?.(error);
      return { success: false, message: errText };
    }

    const data = await res.json();

    const result: ActionState = {
      loading: false,
      result: { type: 'success', message: data.message || 'Acción completada' },
      lastError: null,
    };
    onProgress?.(result);

    return { success: true, message: data.message || 'Acción completada' };
  } catch (err: any) {
    const error: ActionState = {
      loading: false,
      result: { type: 'error', message: err.message || 'Error de conexión' },
      lastError: err.message,
    };
    onProgress?.(error);
    return { success: false, message: err.message || 'Error de conexión' };
  }
}

/**
 * Llama a la CF Function "inactivar".
 * Ejecuta partner_asigna_supervisor(p_participante, p_supervisor: null) en EmpowerLink.
 * Las credenciales se toman desde el entorno de Cloudflare.
 */
export async function inactivarSupervisor(
  p_participante: string,
  onProgress?: (state: ActionState) => void
): Promise<{ success: boolean; message: string }> {
  const base = empowerlinkBaseUrl || '';
  const url = `${base}/functions/empowerlink/inactivar?p_participante=${encodeURIComponent(p_participante)}`;

  onProgress?.({
    loading: true,
    result: { type: 'idle' },
    lastError: null,
  });

  try {
    const adminJwt = await getAdminJwt();
    const res = await fetch(url, {
      method: 'GET',
      headers: buildHeaders(adminJwt),
      cache: 'no-store',
    });

    if (!res.ok) {
      const errText = await res.text();
      const error: ActionState = {
        loading: false,
        result: { type: 'error', message: `Error HTTP ${res.status}: ${errText}` },
        lastError: errText,
      };
      onProgress?.(error);
      return { success: false, message: errText };
    }

    const data = await res.json();

    const result: ActionState = {
      loading: false,
      result: { type: 'success', message: data.message || 'Acción completada' },
      lastError: null,
    };
    onProgress?.(result);

    return { success: true, message: data.message || 'Acción completada' };
  } catch (err: any) {
    const error: ActionState = {
      loading: false,
      result: { type: 'error', message: err.message || 'Error de conexión' },
      lastError: err.message,
    };
    onProgress?.(error);
    return { success: false, message: err.message || 'Error de conexión' };
  }
}

/**
 * Muestra un toast usando el sistema de toasts del portal.
 * El componente ToastHost se monta en main.tsx.
 */
export function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  if (typeof window !== 'undefined' && (window as any).__PORTAL_TOAST__) {
    (window as any).__PORTAL_TOAST__({ type, message });
  } else {
    import('../components/ToastHost').then(({ emitToast }) => emitToast(message, type));
  }
}


