/**
 * ============================================================================
 * "Guías de envío" — cliente del Apps Script (mini programa del portal)
 * ============================================================================
 * Mismo patrón token-URL que ya usa src/track/track.ts:4-5.
 *
 * Sin VITE_GUIAS_GAS_URL / VITE_GUIAS_GAS_TOKEN no se renderiza la lista: el
 * front muestra una tarjeta con el enlace directo a la hoja. Degradar a "mira la
 * hoja" es mejor que degradar a una lista vacía, que parece un error.
 */

/**
 * Las variables de entorno se inyectan en build time. Cloudflare Pages no las
 * tiene configuradas para este mini programa, así que se dejan los valores
 * canónicos como respaldo: sin ellos el portal quedaba mostrando "no configurado"
 * aunque el GAS estuviera publicado y funcionando.
 */
const GAS_URL =
  import.meta.env.VITE_GUIAS_GAS_URL ||
  'https://script.google.com/macros/s/AKfycbxlWAgnwqtwPb929m99sJJ-cx5mRQfRwf6Ic7u9S9_kZaqpXZXqmpgTS-UGdZwD7Dzn3w/exec';
const GAS_TOKEN =
  import.meta.env.VITE_GUIAS_GAS_TOKEN || 'guias-envio-byp-2026-10-06-a8f3c2e1d9b4';

/**
 * Enlace directo al tab, para cuando no hay GAS configurado.
 *
 * OJO con el ID: es `...Fjy8...` con j MINUSCULA. Con `...FJy8...` (mayuscula)
 * Google devuelve 404, no un error de permisos: parece un problema de acceso y
 * hace perder horas.
 */
export const HOJA_GUIAS_URL =
  'https://docs.google.com/spreadsheets/d/1ezbA9CHXicd8oBzYzsFjy8FV7slckxuv-tGvEa2Hux8/edit?gid=1968138153';

export interface GuiaEnvio {
  /** Fila real en la hoja (2..68). Es la clave de escritura. */
  fila: number;
  nombre: string;
  cedula: string;
  celular: string;
  guia: string;
  oficina: string;
  /** '' cuando la celda no tiene link (texto plano "No encontrado en DB"). */
  linkZoom: string;
  reclutador: string;
  comentario: string;
  recibido: boolean;
}

export function hayGasConfigurado(): boolean {
  return Boolean(GAS_URL) && Boolean(GAS_TOKEN);
}

/**
 * Solo se aceptan http/https. La hoja la edita gente a mano, así que un
 * `javascript:` colado en una celda se convertiría en XSS al hacer clic.
 */
function urlSegura(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function linkSeguro(url: string): string {
  return urlSegura(url) ? url : '';
}

class ErrorGas extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErrorGas';
  }
}

async function pedir(metodo: 'GET' | 'POST', cuerpo?: Record<string, unknown>): Promise<unknown> {
  if (!hayGasConfigurado()) {
    throw new ErrorGas('El mini programa de guías no está configurado en este despliegue.');
  }

  const qs = new URLSearchParams({ action: 'filas', token: GAS_TOKEN });
  const init: RequestInit = { redirect: 'follow', cache: 'no-cache' };
  const url = metodo === 'GET' ? `${GAS_URL}?${qs.toString()}` : GAS_URL;

  if (metodo === 'GET') {
    init.method = 'GET';
  } else {
    init.method = 'POST';
    init.headers = { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' };
    init.body = 'payload=' + encodeURIComponent(JSON.stringify({ token: GAS_TOKEN, ...cuerpo }));
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ErrorGas('No se pudo conectar con la hoja. Revisa la conexión e intenta de nuevo.');
  }

  const texto = await res.text();
  let json: any;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new ErrorGas(
      res.ok ? 'La hoja devolvió una respuesta que no se entiende.' : `Error ${res.status} de la hoja.`
    );
  }

  if (!res.ok || !json?.ok) {
    throw new ErrorGas(json?.error || `Error ${res.status} de la hoja.`);
  }
  return json;
}

/** El GAS manda texto plano; se normaliza sin confiar en sus tipos. */
function normalizar(f: any): GuiaEnvio {
  return {
    fila: Number(f.fila) || 0,
    nombre: String(f.nombre ?? ''),
    cedula: String(f.cedula ?? ''),
    celular: String(f.celular ?? ''),
    guia: String(f.guia ?? ''),
    oficina: String(f.oficina ?? ''),
    linkZoom: linkSeguro(String(f.linkZoom ?? '')),
    reclutador: String(f.reclutador ?? ''),
    comentario: String(f.comentario ?? ''),
    recibido: f.recibido === true,
  };
}

export async function cargarGuias(): Promise<GuiaEnvio[]> {
  const json = (await pedir('GET')) as { filas?: unknown[] };
  if (!Array.isArray(json.filas)) return [];
  return json.filas.map(normalizar);
}

/**
 * Las dos escrituras devuelven la fila YA escrita en la hoja: el front aplica
 * esa fila y no su propio estado local, para que lo que se ve sea lo que quedó.
 */
async function escribir(fila: number, cuerpo: Record<string, unknown>): Promise<GuiaEnvio> {
  const json = (await pedir('POST', { fila, ...cuerpo })) as { fila?: unknown };
  return normalizar(json.fila);
}

export async function marcarRecibido(fila: number, recibido: boolean): Promise<GuiaEnvio> {
  return escribir(fila, {
    recibido: recibido ? 'SI' : '',
  });
}

export async function guardarComentario(fila: number, texto: string): Promise<GuiaEnvio> {
  return escribir(fila, { comentario: texto });
}