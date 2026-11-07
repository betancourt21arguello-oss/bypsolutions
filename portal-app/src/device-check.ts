export type PhoneChoice = "iphone" | "samsung" | "pixel";
export type EquipoMarca = "iphone" | "galaxy" | "pixel";
export type EquipoPlataforma = "iphone" | "iphone_escritorio" | "android" | "otro";
export type Verificacion = "verificado" | "no_verificable" | "bloqueado";
export type VeredictoEquipo = "ok" | "otro_compatible" | "bloqueo";
export type MotivoBloqueo = "computador" | "plataforma" | "incompatible" | "no_reconocido";

export const ETIQUETA_MARCA: Record<EquipoMarca, string> = {
  iphone: "iPhone",
  galaxy: "Samsung Galaxy",
  pixel: "Google Pixel",
};
export const MARCA_DE_CHOICE: Record<PhoneChoice, EquipoMarca> = {
  iphone: "iphone",
  samsung: "galaxy",
  pixel: "pixel",
};
export function etiquetaChoice(choice: PhoneChoice): string {
  return ETIQUETA_MARCA[MARCA_DE_CHOICE[choice]];
}

export interface DeviceDetection {
  plataforma: EquipoPlataforma;
  modelo: string;
  fuente: "" | "navegador" | "verificación del navegador";
  modeloOculto: boolean;
}
export interface EquipoClasificacion {
  clase: "ok" | "incompatible" | "desconocido" | "sindato";
  marca: EquipoMarca | null;
  detalle: string;
}
export interface EquipoVeredicto {
  veredicto: VeredictoEquipo;
  motivo?: MotivoBloqueo;
  detectadoMarca: EquipoMarca | null;
  detalle: string;
  verificacion: Verificacion;
}
export interface EquipoVerificacion {
  declarado: PhoneChoice;
  declarado_etiqueta: string;
  detectado: string;
  plataforma: EquipoPlataforma;
  fuente: string;
  verificacion: Verificacion;
}

/**
 * Prefijos Samsung compatibles (Galaxy S21 en adelante).
 *
 * El modelo NO se compara entero: se compara el PREFIJO de la gama, que es
 * "SM-" + la letra de la familia + sus 3 digitos. Asi, "SM-S942B",
 * "SM-S942B/DS" (el dual-SIM) y "sm-s942b" caen todos en la clave "SM-S942".
 * Ver `normalizarModelo`.
 *
 * La ultima fila es la familia S26 (S942 = base, S947 = Plus, S948 = Ultra) y
 * el S25 FE, que el navegador reporta como "SM-S942B/DS".
 */
const SAM_OK = new Set([
  "SM-G990", "SM-G991", "SM-G996", "SM-G998",
  "SM-S711", "SM-S721", "SM-S731", "SM-S901", "SM-S906", "SM-S908",
  "SM-S911", "SM-S916", "SM-S918", "SM-S921", "SM-S926", "SM-S928",
  "SM-S931", "SM-S936", "SM-S937", "SM-S938",
  // Galaxy S26 / S25 FE. El S25 FE y los dual-SIM llegan como "SM-S942B/DS".
  "SM-S942", "SM-S947", "SM-S948",
]);
const OTRAS_MARCAS: Array<[string, string]> = [
  ["MOTO", "Motorola"], ["REDMI", "Redmi"], ["XIAOMI", "Xiaomi"],
  ["HUAWEI", "Huawei"], ["INFINIX", "Infinix"], ["TECNO", "Tecno"],
  ["OPPO", "Oppo"], ["REALME", "Realme"], ["VIVO", "Vivo"],
  ["NOKIA", "Nokia"], ["HONOR", "Honor"], ["ZTE", "ZTE"],
  ["ALCATEL", "Alcatel"], ["CPH", "Oppo"], ["RMX", "Realme"],
  ["ONEPLUS", "OnePlus"], ["LM-", "LG"], ["LG-", "LG"],
];

function fromUA(ua: string, touch: number): DeviceDetection {
  if (/iPhone|iPod/.test(ua)) return { plataforma: "iphone", modelo: "", fuente: "navegador", modeloOculto: true };
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return { plataforma: "iphone_escritorio", modelo: "", fuente: "navegador", modeloOculto: true };
  if (/Android/.test(ua)) {
    const model = ua.match(/Android[^;]*;\s*([^;)]+)\)/)?.[1]?.trim() || "";
    return { plataforma: "android", modelo: model === "K" ? "" : model, fuente: model && model !== "K" ? "navegador" : "", modeloOculto: !model || model === "K" };
  }
  return { plataforma: "otro", modelo: "", fuente: "navegador", modeloOculto: true };
}

export async function detectEquipo(timeoutMs = 1500): Promise<DeviceDetection> {
  if (typeof navigator === "undefined") return { plataforma: "otro", modelo: "", fuente: "", modeloOculto: true };
  const result = fromUA(navigator.userAgent || "", navigator.maxTouchPoints || 0);
  if (result.plataforma !== "android") return result;
  const hints = (navigator as Navigator & { userAgentData?: { getHighEntropyValues?: (h: string[]) => Promise<{ model?: string }> } }).userAgentData;
  if (!hints?.getHighEntropyValues) return result;
  try {
    const data = await Promise.race([hints.getHighEntropyValues(["model"]), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]);
    if (data?.model && data.model !== "K") { result.modelo = data.model; result.fuente = "verificación del navegador"; result.modeloOculto = false; }
  } catch { /* conservar User-Agent */ }
  return result;
}

/**
 * Normaliza el modelo tal y como lo reporta el navegador antes de compararlo.
 *
 * Samsung cuelga la variante al final del modelo: el dual-SIM es "/DS"
 * ("SM-S942B/DS"), el de operadora "/DSN", etc. Ese sufijo no cambia la gama,
 * asi que se corta en la primera barra. Tambien se pasa a mayusculas, porque el
 * User-Agent puede venir en minusculas.
 *
 * Es lo que hace que "SM-S942B/DS", "SM-S942B" y "sm-s942b" se clasifiquen
 * igual (prefijo "SM-S942", que esta en SAM_OK) en vez de que la barra deje el
 * equipo fuera de la whitelist y se pierda la postulacion entera.
 */
export function normalizarModelo(modelo: string): string {
  return String(modelo || "").trim().toUpperCase().split("/")[0].trim();
}

export function clasificarEquipo(modelo: string, iphone: boolean): EquipoClasificacion {
  if (iphone) return { clase: "ok", marca: "iphone", detalle: "iPhone" };
  const value = String(modelo || "").trim();
  if (!value || value.toUpperCase() === "K") return { clase: "sindato", marca: null, detalle: "" };
  const upper = normalizarModelo(value);
  const pixel = upper.match(/PIXEL\s*(\d+)/);
  if (pixel) return Number(pixel[1]) >= 6
    ? { clase: "ok", marca: "pixel", detalle: `Pixel ${Number(pixel[1])}` }
    : { clase: "incompatible", marca: "pixel", detalle: `un Pixel ${Number(pixel[1])} (anterior al 6)` };
  if (/PIXEL\s*FOLD/.test(upper)) return { clase: "ok", marca: "pixel", detalle: "Pixel Fold" };
  const samsung = upper.match(/SM-([A-Z])(\d{3})/);
  if (samsung) {
    const prefix = `SM-${samsung[1]}${samsung[2]}`;
    return SAM_OK.has(prefix)
      ? { clase: "ok", marca: "galaxy", detalle: `Galaxy compatible (${prefix})` }
      : { clase: "incompatible", marca: "galaxy", detalle: `un Samsung ${prefix}` };
  }
  for (const [prefix, name] of OTRAS_MARCAS) {
    if (upper.startsWith(prefix)) return { clase: "incompatible", marca: null, detalle: `un ${name} (${value})` };
  }
  if (/^\d{4}/.test(upper)) return { clase: "incompatible", marca: null, detalle: `un Xiaomi o afín (${value})` };
  return { clase: "desconocido", marca: null, detalle: value };
}

export function verificarSeleccion(declarado: PhoneChoice, det: DeviceDetection): EquipoVeredicto {
  const c = clasificarEquipo(det.modelo, det.plataforma === "iphone");
  const base = { detectadoMarca: c.marca, detalle: c.detalle };
  if (declarado === "iphone") {
    if (det.plataforma === "iphone") return { ...base, veredicto: "ok", verificacion: "no_verificable" };
    if (det.plataforma === "android") return { ...base, veredicto: "bloqueo", motivo: "plataforma", verificacion: "bloqueado", detalle: c.detalle || "un equipo Android" };
    return { ...base, veredicto: "bloqueo", motivo: "computador", verificacion: "bloqueado" };
  }
  if (det.plataforma === "iphone" || det.plataforma === "iphone_escritorio") return { ...base, veredicto: "bloqueo", motivo: det.plataforma === "iphone" ? "plataforma" : "computador", verificacion: "bloqueado", detalle: det.plataforma === "iphone" ? "un iPhone" : c.detalle };
  if (c.clase === "incompatible") return { ...base, veredicto: "bloqueo", motivo: "incompatible", verificacion: "bloqueado" };
  if (det.plataforma === "otro") return { ...base, veredicto: "bloqueo", motivo: "computador", verificacion: "bloqueado" };
  if (c.clase === "ok") return c.marca === MARCA_DE_CHOICE[declarado] ? { ...base, veredicto: "ok", verificacion: "verificado" } : { ...base, veredicto: "otro_compatible", verificacion: "bloqueado" };
  if (c.clase === "desconocido") return { ...base, veredicto: "bloqueo", motivo: "no_reconocido", verificacion: "bloqueado" };
  return { ...base, veredicto: "ok", verificacion: "no_verificable" };
}

export function pistaEquipo(det: DeviceDetection): string | null {
  if (det.plataforma === "iphone" || det.plataforma === "iphone_escritorio") return "Parece que estás en un iPhone. Confírmalo tocando la opción.";
  const c = clasificarEquipo(det.modelo, false);
  return c.clase === "ok" ? `Parece que estás en ${c.marca === "pixel" ? "un Google Pixel" : "un Samsung Galaxy"}. Confírmalo tocando la opción.` : null;
}

export function mensajeBloqueo(declarado: PhoneChoice, v: EquipoVeredicto): string {
  const label = etiquetaChoice(declarado);
  if (v.motivo === "computador") return "Estás entrando desde un computador. Continúa desde el celular compatible que usarás para trabajar.";
  if (v.motivo === "plataforma") return `Elegiste ${label}, pero el navegador muestra otro dispositivo${v.detalle ? `: ${v.detalle}` : ""}.`;
  if (v.motivo === "incompatible") return `Elegiste ${label}, pero detectamos ${v.detalle}. Ese equipo no cumple el requisito mínimo.`;
  if (v.motivo === "no_reconocido") return "No pudimos identificar un equipo compatible. Se requiere iPhone 12+, Pixel 6+ o Galaxy S21+.";
  return `El equipo detectado (${v.detalle || "otro"}) no coincide con ${label}.`;
}

export function construirRegistro(det: DeviceDetection, declarado: PhoneChoice, verificacion: Verificacion): EquipoVerificacion {
  return { declarado, declarado_etiqueta: etiquetaChoice(declarado), detectado: det.modelo || (det.plataforma === "iphone" ? "iPhone (modelo no expuesto)" : det.plataforma), plataforma: det.plataforma, fuente: det.fuente, verificacion };
}
