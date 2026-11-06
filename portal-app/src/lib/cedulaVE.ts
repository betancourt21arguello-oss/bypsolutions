// ============================================================
// Integración con la API de CedulaVE para validar cédulas venezolenas
// API: https://api.cedula.com.ve/api/v1
// ============================================================

const CEDULA_API_BASE = 'https://api.cedula.com.ve/api/v1';
const APP_ID = '9527';
const TOKEN = 'c21830ebe182ab78604fbec67cf7d814';

export interface CedulaVEData {
  nacionalidad: string;
  cedula: string;
  rif: string;
  primer_apellido: string;
  segundo_apellido: string;
  primer_nombre: string;
  segundo_nombre: string;
  cne: {
    estado: string;
    municipio: string;
    parroquia: string;
    centro_electoral: string;
  };
  request_date: string;
}

export interface CedulaVEResponse {
  error: boolean;
  error_str: string | boolean;
  data: CedulaVEData | null;
}

/**
 * Valida una cédula venezolana usando la API de CedulaVE
 */
export async function validateCedulaVE(
  nacionalidad: 'V' | 'E',
  cedula: string
): Promise<{ success: boolean; data?: CedulaVEData; error?: string }> {
  try {
    const url = CEDULA_API_BASE + '?app_id=' + APP_ID + '&token=' + TOKEN + '&nacionalidad=' + nacionalidad + '&cedula=' + cedula;
    
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      return { success: false, error: 'Error HTTP: ' + response.status };
    }

    const result: CedulaVEResponse = await response.json();

    if (result.error || result.error_str) {
      return { success: false, error: typeof result.error_str === 'string' ? result.error_str : 'Cédula no encontrada' };
    }

    if (!result.data) {
      return { success: false, error: 'No se recibieron datos de la API' };
    }

    return { success: true, data: result.data };
  } catch (err) {
    console.error('Error validando cédula:', err);
    return { success: false, error: 'Error de conexión con el servicio de validación' };
  }
}

/**
 * Formatea los datos de CedulaVE para usar en el formulario
 */
export function formatCedulaVEData(data: CedulaVEData): {
  fullName: string;
  estado: string;
  municipio: string;
  parroquia: string;
} {
  const fullName = [data.primer_nombre, data.segundo_nombre, data.primer_apellido, data.segundo_apellido].filter(Boolean).join(' ');

  return {
    fullName,
    estado: data.cne.estado,
    municipio: data.cne.municipio,
    parroquia: data.cne.parroquia,
  };
}
