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
 *   - /functions/empowerlink/entregar-headmount
 *   - /functions/empowerlink/inactivar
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

/** Helper to read the admin JWT from the browser's localStorage. */
function getAdminJwt(): string | null {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('sb-hslkvkczkmewxzipyxdc-auth-token');
  if (!stored) return null;
  try {
    return JSON.parse(stored).access_token as string;
  } catch {
    return null;
  }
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
  const url = empowerlinkBaseUrl
    ? `${empowerlinkBaseUrl}/functions/empowerlink/entregar-headmount`
    : `/functions/empowerlink/entregar-headmount`;

  onProgress?.({
    loading: true,
    result: { type: 'idle' as any, message: '' },
    lastError: null,
  });

  try {
    const adminJwt = getAdminJwt();
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': adminJwt ? `Bearer ${adminJwt}` : undefined,
      },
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
  const url = empowerlinkBaseUrl
    ? `${empowerlinkBaseUrl}/functions/empowerlink/inactivar`
    : `/functions/empowerlink/inactivar`;

  onProgress?.({
    loading: true,
    result: { type: 'idle' as any, message: '' },
    lastError: null,
  });

  try {
    const adminJwt = getAdminJwt();
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': adminJwt ? `Bearer ${adminJwt}` : undefined,
      },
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
 * Muestra un toast (se reutiliza el sistema de toasts del portal si existe).
 * Si no hay implementación global, usa window.alert como fallback.
 */
export function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  if (typeof window !== 'undefined' && (window as any).__PORTAL_TOAST__) {
    (window as any).__PORTAL_TOAST__({ type, message });
  } else {
    window.alert(message);
  }
}


