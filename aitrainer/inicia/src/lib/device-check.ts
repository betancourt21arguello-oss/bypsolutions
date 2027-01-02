/**
 * Verificación del equipo REAL desde el navegador.
 *
 * Es el mismo truco de validación de equipo que usan otras plataformas de captura:
 *   1. Se lee la plataforma real en navigator.userAgent (iPhone / Android / computador).
 *   2. En Android se pide además navigator.userAgentData.getHighEntropyValues(['model'])
 *      (Client Hints de alta entropía) → revela el modelo exacto (SM-S918B, Pixel 8, …)
 *      incluso cuando el UA viene reducido. Esa fuente vale más: "verificación del navegador".
 *   3. El modelo real se clasifica contra una lista blanca (iPhone 12+, Pixel 6+, Galaxy S21+).
 *   4. Se compara lo que el usuario DECLARÓ contra lo DETECTADO: si no concuerdan, se bloquea.
 *
 * No usa permisos ni llamadas al servidor: todo ocurre en el cliente.
 *
 * IMPORTANTE: nada de esto se evalúa al importar el módulo (el export estático se
 * prerenderiza en Node, donde `navigator` no existe). Solo se llama desde handlers/efectos.
 */

/** Opciones del paso 1 del quiz ("¿Tienes un teléfono compatible?"). */
export type PhoneChoice = "iphone" | "samsung" | "pixel";

/** Marca real detectada en el equipo. */
export type EquipoMarca = "iphone" | "galaxy" | "pixel";

export type EquipoPlataforma = "iphone" | "iphone_escritorio" | "android" | "otro";

/** Etiqueta legible de cada marca (para mensajes y para el lead). */
export const ETIQUETA_MARCA: Record<EquipoMarca, string> = {
  iphone: "iPhone",
  galaxy: "Samsung Galaxy",
  pixel: "Google Pixel",
};

/** Marca esperada según la opción que tocó el usuario. */
export const MARCA_DE_CHOICE: Record<PhoneChoice, EquipoMarca> = {
  iphone: "iphone",
  samsung: "galaxy",
  pixel: "pixel",
};

/** Etiqueta de la opción declarada. */
export function etiquetaChoice(choice: PhoneChoice): string {
  return ETIQUETA_MARCA[MARCA_DE_CHOICE[choice]];
}

/** "un iPhone" / "un Samsung Galaxy" / "un Google Pixel" — para frases completas. */
export function fraseChoice(choice: PhoneChoice): string {
  return choice === "iphone" ? "un iPhone" : choice === "samsung" ? "un Samsung Galaxy" : "un Google Pixel";
}

/**
 * Opción declarable que corresponde a la detección real, pero solo cuando el
 * equipo detectado es un celular compatible. Si el equipo real no es compatible
 * (computador, tableta, modelo viejo) devuelve null: no hay nada que confirmar.
 */
export function choiceDetectado(det: DeviceDetection): PhoneChoice | null {
  if (det.plataforma === "iphone") return "iphone";
  if (det.plataforma !== "android") return null;
  const c = clasificarEquipo(det.modelo, false);
  if (c.clase !== "ok" || !c.marca) return null;
  return c.marca === "galaxy" ? "samsung" : "pixel";
}

/** Modelos Samsung compatibles (Galaxy S21 en adelante) — misma lista del validador. */
const SAM_OK: Record<string, boolean> = {
  "SM-G990": true,
  "SM-G991": true,
  "SM-G996": true,
  "SM-G998": true,
  "SM-S711": true,
  "SM-S721": true,
  "SM-S731": true,
  "SM-S901": true,
  "SM-S906": true,
  "SM-S908": true,
  "SM-S911": true,
  "SM-S916": true,
  "SM-S918": true,
  "SM-S921": true,
  "SM-S926": true,
  "SM-S928": true,
  "SM-S931": true,
  "SM-S936": true,
  "SM-S937": true,
  "SM-S938": true,
  "SM-S942": true,
  "SM-S947": true,
  "SM-S948": true,
};

/** Prefijos de otras marcas → nombre legible, para explicar el bloqueo. */
const OTRAS_MARCAS: Array<[string, string]> = [
  ["MOTO", "Motorola"],
  ["REDMI", "Redmi"],
  ["XIAOMI", "Xiaomi"],
  ["HUAWEI", "Huawei"],
  ["INFINIX", "Infinix"],
  ["TECNO", "Tecno"],
  ["OPPO", "Oppo"],
  ["REALME", "Realme"],
  ["VIVO", "Vivo"],
  ["NOKIA", "Nokia"],
  ["HONOR", "Honor"],
  ["ZTE", "ZTE"],
  ["ALCATEL", "Alcatel"],
  ["CPH", "Oppo"],
  ["RMX", "Realme"],
  ["ONEPLUS", "OnePlus"],
  ["LM-", "LG"],
  ["LG-", "LG"],
];

export interface DeviceDetection {
  plataforma: EquipoPlataforma;
  /** Modelo real reportado por el navegador (p. ej. "SM-S918B" o "Pixel 8"). */
  modelo: string;
  fuente: "" | "navegador" | "verificación del navegador";
  /** true cuando el navegador no expone el modelo (UA reducido y sin Client Hints). */
  modeloOculto: boolean;
}

interface ClientHintsLike {
  getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string }>;
}

/** Paso 1: plataforma + modelo desde el User-Agent (idéntico al validador). */
function clasificarConUA(ua: string, maxTouchPoints: number): DeviceDetection {
  if (/iPhone|iPod/.test(ua)) {
    return { plataforma: "iphone", modelo: "", fuente: "navegador", modeloOculto: true };
  }
  // iPadOS moderno se hace pasar por Macintosh; con multitáctil es un iPad, no un PC.
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) {
    return { plataforma: "iphone_escritorio", modelo: "", fuente: "navegador", modeloOculto: true };
  }
  if (/Android/.test(ua)) {
    const m = ua.match(/Android[^;]*;\s*([^;)]+)\)/);
    const modelo = m && m[1] && m[1].trim() !== "K" ? m[1].trim() : "";
    return {
      plataforma: "android",
      modelo,
      fuente: modelo ? "navegador" : "",
      modeloOculto: !modelo,
    };
  }
  return { plataforma: "otro", modelo: "", fuente: "navegador", modeloOculto: true };
}

/**
 * Paso 2: modelo real. El UA suele venir reducido en Android, así que se refuerza con
 * Client Hints de alta entropía (con timeout para no colgar la UI si el navegador no responde).
 */
export async function detectEquipo(timeoutMs = 1500): Promise<DeviceDetection> {
  if (typeof navigator === "undefined") {
    return { plataforma: "otro", modelo: "", fuente: "", modeloOculto: true };
  }
  const det = clasificarConUA(navigator.userAgent || "", navigator.maxTouchPoints || 0);
  if (det.plataforma !== "android") return det;

  const uaData = (navigator as unknown as { userAgentData?: ClientHintsLike }).userAgentData;
  if (!uaData?.getHighEntropyValues) return det;

  try {
    const data = await Promise.race([
      uaData.getHighEntropyValues(["model"]),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
    if (data && data.model && data.model !== "K") {
      det.modelo = data.model;
      det.fuente = "verificación del navegador";
      det.modeloOculto = false;
    }
  } catch {
    /* el User-Agent queda como única fuente */
  }
  return det;
}

export type EquipoClase = "ok" | "incompatible" | "desconocido" | "sindato";

export interface EquipoClasificacion {
  clase: EquipoClase;
  marca: EquipoMarca | null;
  detalle: string;
}

/**
 * Paso 3: ¿el equipo real está en la lista del programa?
 * `plataformaIphone` es true cuando el UA ya dijo "iPhone" (su modelo no es legible).
 */
export function clasificarEquipo(modelo: string, plataformaIphone: boolean): EquipoClasificacion {
  if (plataformaIphone) return { clase: "ok", marca: "iphone", detalle: "iPhone" };

  const m = String(modelo || "").trim();
  if (!m || m.toUpperCase() === "K") return { clase: "sindato", marca: null, detalle: "" };
  const M = m.toUpperCase();

  const px = M.match(/PIXEL\s*(\d+)/);
  if (px) {
    const n = parseInt(px[1], 10);
    if (n >= 6) return { clase: "ok", marca: "pixel", detalle: `Pixel ${n}` };
    return { clase: "incompatible", marca: "pixel", detalle: `un Pixel ${n} (anterior al 6)` };
  }
  if (/PIXEL\s*FOLD/.test(M)) return { clase: "ok", marca: "pixel", detalle: "Pixel Fold" };

  const sm = M.match(/SM-([A-Z])(\d{3})/);
  if (sm) {
    const pref = `SM-${sm[1]}${sm[2]}`;
    if (SAM_OK[pref]) {
      return { clase: "ok", marca: "galaxy", detalle: `Galaxy compatible (${pref})` };
    }
    const nombres: Record<string, string> = {
      A: "línea A",
      J: "línea J",
      M: "línea M",
      N: "línea Note",
      F: "plegable",
      T: "tablet",
      E: "línea E",
      G: "Galaxy anterior al S21",
      S: "Galaxy anterior al S22",
    };
    const linea = nombres[sm[1]] ?? `serie ${sm[1]}`;
    return { clase: "incompatible", marca: "galaxy", detalle: `un Samsung ${linea} (${pref})` };
  }

  for (const [prefijo, nombre] of OTRAS_MARCAS) {
    if (M.indexOf(prefijo) === 0) {
      return { clase: "incompatible", marca: null, detalle: `un ${nombre} (${m})` };
    }
  }
  if (/^\d{4}/.test(M)) return { clase: "incompatible", marca: null, detalle: `un Xiaomi o afín (${m})` };

  return { clase: "desconocido", marca: null, detalle: m };
}

export type MotivoBloqueo = "computador" | "plataforma" | "incompatible" | "no_reconocido";

export type Verificacion = "verificado" | "no_verificable" | "bloqueado";

export type VeredictoEquipo = "ok" | "otro_compatible" | "bloqueo";

export interface EquipoVeredicto {
  veredicto: VeredictoEquipo;
  motivo?: MotivoBloqueo;
  /** Marca real cuando se pudo clasificar. */
  detectadoMarca: EquipoMarca | null;
  /** Texto legible del equipo detectado ("un Galaxy compatible (SM-S918)"). */
  detalle: string;
  verificacion: Verificacion;
}

/** Paso 4: ¿lo declarado concuerda con el equipo real? (puerto de `verificarYContinuar`) */
export function verificarSeleccion(declarado: PhoneChoice, det: DeviceDetection): EquipoVeredicto {
  const c = clasificarEquipo(det.modelo, det.plataforma === "iphone");
  const base = {
    detectadoMarca: c.marca,
    detalle: c.detalle,
  };

  if (declarado === "iphone") {
    if (det.plataforma === "iphone") {
      return {
        ...base,
        veredicto: "ok",
        verificacion: "no_verificable",
      };
    }
    if (det.plataforma === "android") {
      return {
        ...base,
        veredicto: "bloqueo",
        motivo: "plataforma",
        verificacion: "bloqueado",
        detalle: c.detalle || "un equipo Android",
      };
    }
    return { ...base, veredicto: "bloqueo", motivo: "computador", verificacion: "bloqueado" };
  }

  // Declaró un Android (Samsung / Pixel) y está entrando desde un iPhone.
  if (det.plataforma === "iphone" || det.plataforma === "iphone_escritorio") {
    const esIphone = det.plataforma === "iphone";
    return {
      ...base,
      veredicto: "bloqueo",
      motivo: esIphone ? "plataforma" : "computador",
      verificacion: "bloqueado",
      detalle: esIphone ? "un iPhone" : c.detalle,
    };
  }
  if (c.clase === "incompatible") {
    return { ...base, veredicto: "bloqueo", motivo: "incompatible", verificacion: "bloqueado" };
  }
  if (det.plataforma === "otro") {
    return { ...base, veredicto: "bloqueo", motivo: "computador", verificacion: "bloqueado" };
  }
  if (c.clase === "ok") {
    if (c.marca === MARCA_DE_CHOICE[declarado]) {
      return { ...base, veredicto: "ok", verificacion: "verificado" };
    }
    return { ...base, veredicto: "otro_compatible", verificacion: "bloqueado" };
  }
  if (c.clase === "desconocido") {
    return { ...base, veredicto: "bloqueo", motivo: "no_reconocido", verificacion: "bloqueado" };
  }
  // Sin dato: el navegador no expone el modelo → no verificable (igual que el validador).
  return { ...base, veredicto: "ok", verificacion: "no_verificable" };
}

/** Pista previa ("Parece que estás en un iPhone…") — puerto de `detectarMarca()`. */
export function pistaEquipo(det: DeviceDetection): string | null {
  let marca: EquipoMarca | null = null;
  if (det.plataforma === "iphone" || det.plataforma === "iphone_escritorio") {
    marca = "iphone";
  } else {
    const c = clasificarEquipo(det.modelo, false);
    // Solo se insinúa una marca cuando el equipo real ya pasó la lista del programa.
    if (c.clase !== "ok") return null;
    marca = c.marca;
  }
  if (!marca) return null;
  const choice: PhoneChoice = marca === "galaxy" ? "samsung" : marca;
  return `Parece que estás en ${fraseChoice(choice)}. Confírmalo tocando la opción.`;
}

/** Título de la pantalla de bloqueo, según el motivo detectado. */
export function tituloBloqueo(veredicto: EquipoVeredicto): string {
  if (veredicto.motivo === "computador") return "Continúa desde tu celular";
  if (veredicto.motivo === "no_reconocido") return "Este equipo no está en la lista";
  return "Este no es el celular que elegiste";
}

/** Explicación del bloqueo (mismos textos del validador, adaptados a las 3 opciones). */
export function mensajeBloqueo(declarado: PhoneChoice, veredicto: EquipoVeredicto): string {
  const etiqueta = etiquetaChoice(declarado);
  const detalle = veredicto.detalle || "otro equipo";
  switch (veredicto.motivo) {
    case "computador":
      return `Estás entrando desde un computador y el registro debe hacerse desde el celular con el que vas a grabar. Abre este mismo enlace desde tu ${etiqueta} y continúa allá.`;
    case "plataforma":
      return `Elegiste ${etiqueta}, pero estás entrando desde ${detalle}. Si tu ${etiqueta} es otro equipo, abre este mismo enlace desde ese celular y continúa allá.`;
    case "incompatible":
      return `Elegiste ${etiqueta}, pero detectamos que estás entrando desde ${detalle}, que no es compatible con la app. Si tu ${etiqueta} es otro equipo, abre este mismo enlace desde ese celular y continúa allá.`;
    case "no_reconocido":
      return `Detectamos que estás entrando desde un equipo que no está en la lista del programa (detectamos: ${detalle}). El programa funciona con iPhone 12 o más nuevo, Pixel 6 o más nuevo, o Galaxy S21 o más nuevo. Si tu ${etiqueta} es otro equipo, abre este mismo enlace desde ese celular y continúa allá.`;
    default: {
      const nombreMarca =
        veredicto.detectadoMarca === "pixel"
          ? "un Pixel"
          : veredicto.detectadoMarca === "galaxy"
            ? "un Galaxy"
            : "un iPhone";
      return `Elegiste ${etiqueta}, pero detectamos que estás en ${nombreMarca} compatible. Ese equipo sí es compatible con la app: vuelve a elegir el modelo correcto para que la verificación concuerde.`;
    }
  }
}

/** Registro de la verificación que queda guardado en el lead (`respuestas_quiz`). */
export interface EquipoVerificacion {
  declarado: PhoneChoice;
  declarado_etiqueta: string;
  detectado: string;
  plataforma: EquipoPlataforma;
  fuente: string;
  verificacion: Verificacion;
}

/** Construye el registro de verificación del equipo que viaja con el lead. */
export function construirRegistro(
  det: DeviceDetection,
  declarado: PhoneChoice,
  verificacion: Verificacion,
): EquipoVerificacion {
  const detectado =
    det.modelo || (det.plataforma === "iphone" ? "iPhone (modelo no expuesto)" : det.plataforma);
  return {
    declarado,
    declarado_etiqueta: etiquetaChoice(declarado),
    detectado,
    plataforma: det.plataforma,
    fuente: det.fuente,
    verificacion,
  };
}

