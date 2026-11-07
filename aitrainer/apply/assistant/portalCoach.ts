// ============================================================
// El coach: lo que le explicamos al usuario del portal de EmpowerLink
// ------------------------------------------------------------
// El portal va embebido en un iframe servido por nuestro proxy (/empowerlink/*),
// asi que su HTML es de otra gente y sus errores no se pueden editar desde aca.
// Se pueden traducir y anticipar, que es lo que hace este archivo.
//
// QUEJAS REALES (medidas el 2026-09-27 en registro.html, tras sb.auth.signUp):
//
//   "No pudimos crear tu cuenta en este momento. Intenta de nuevo en unos
//    minutos; si sigue igual, escribenos por WhatsApp. (Detalle: Password is
//    known to be weak and easy to guess, please choose a different one.)"
//
// Ese texto lo arma el portal: mete la causa real de Supabase Auth entre
// parentesis y la esconde detras de un "intenta de nuevo". El campo, ademas,
// anuncia `placeholder="Mínimo 8 caracteres"`, que es lo UNICO que el portal
// valida en el navegador: la complejidad la exige Supabase, despues, y llega
// como rechazo sin explicar que falta.
//
// QUE HACE ESTE ARCHIVO
//   1. REGLAS_CONTRASENA: la lista de requisitos, en un solo sitio. Se
//      interpolan dentro de BRIDGE_SOURCE (ver bridge.ts) para pintar la lista
//      bajo el campo del portal, y se usan aqui para traducir el rechazo. Si
//      cambian en un lado, cambian en los dos.
//   2. explicarErrorPortal(): traduce los errores conocidos del portal. Si el
//      texto no es ninguno de esos, devuelve null y la interfaz sigue mostrando
//      el original: preferimos no inventar una explicacion que no sea la real.
//
// La contrasena NUNCA sale del iframe: el bridge lee el valor ahi mismo para
// marcar los requisitos y le manda al padre un booleano, nada mas.
// ============================================================

/** Longitud minima que revisa el portal en el navegador (registro.html). */
export const LONGITUD_MINIMA = 8;

/**
 * Cada regla con un PATRON, no con una funcion: asi el mismo patron se
 * interpola al bridge y se evalua aca, y los dos lados cuentan igual.
 */
export interface ReglaContrasena {
  id: string;
  texto: string;
  patron: string;
}

export const REGLAS_CONTRASENA: ReglaContrasena[] = [
  { id: "largo", texto: `Al menos ${LONGITUD_MINIMA} caracteres`, patron: `^.{${LONGITUD_MINIMA},}$` },
  { id: "mayus", texto: "Una mayúscula", patron: "[A-ZÁÉÍÓÚÑ]" },
  { id: "minus", texto: "Una minúscula", patron: "[a-záéíóúñ]" },
  { id: "numero", texto: "Un número", patron: "[0-9]" },
  { id: "simbolo", texto: "Un símbolo (por ejemplo *)", patron: "[^A-Za-z0-9\\s]" },
];

/** Lo que se muestra como ejemplo. El usuario puede usarlo o inventar el suyo. */
export const EJEMPLO_CONTRASENA = "entrenar.AI2026*";

/** Aviso aparte: no es un requisito del portal, pero evita el rechazo mas comun. */
export const AVISO_CONTRASENA =
  "Evita secuencias muy conocidas (123456, password, tu nombre): el portal las rechaza por ser fáciles de adivinar.";

/** Texto de una linea, para el coach de arriba del iframe. */
export const RESUMEN_REGLAS = `${LONGITUD_MINIMA}+ caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 símbolo`;

export interface ResultadoContrasena {
  cumple: boolean;
  reglas: { id: string; ok: boolean }[];
}

/** Evalua la contrasena contra las reglas. Se usa dentro y fuera del iframe. */
export function evaluarContrasena(valor: string | null | undefined): ResultadoContrasena {
  const v = valor || "";
  const reglas = REGLAS_CONTRASENA.map((r) => ({ id: r.id, ok: new RegExp(r.patron).test(v) }));
  return { cumple: reglas.every((r) => r.ok), reglas };
}

/**
 * Los requisitos que la contrasena NO cumple todavia, en el MISMO orden en que
 * se los muestra al usuario.
 *
 * Se devuelven como las propias reglas y no como ids sueltos para que quien los
 * pinte no tenga que volver a buscarlos.
 */
export function requisitosPendientes(valor: string | null | undefined): ReglaContrasena[] {
  const r = evaluarContrasena(valor);
  return REGLAS_CONTRASENA.filter((_regla, i) => !r.reglas[i].ok);
}

/**
 * Los IDS de los requisitos pendientes, y solo eso.
 *
 * Es lo unico que cruza del iframe al padre: el texto de la contrasena se
 * queda adentro. El padre reconstruye los textos con REGLAS_CONTRASENA, de modo
 * que el mensaje de arriba y la lista del portal no pueden quedar distintos.
 */
export function idsPendientes(valor: string | null | undefined): string[] {
  return requisitosPendientes(valor).map((r) => r.id);
}

/** Baja la inicial de un texto para que encaje dentro de una frase. */
function enMinuscula(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

/**
 * Los textos de los requisitos con esos ids, en el orden de la lista y sin
 * mayuscula inicial ("Al menos 8 caracteres" -> "al menos 8 caracteres").
 */
export function textosDe(ids: string[]): string[] {
  const pedidos = new Set(ids);
  return REGLAS_CONTRASENA.filter((r) => pedidos.has(r.id)).map((r) => enMinuscula(r.texto));
}

/**
 * El mensaje de bloqueo: "Falta: una minuscula" / "Faltan: una mayuscula, un numero".
 *
 * Dice QUE falta, no "contrasena invalida". Ese matiz es todo el trabajo: el
 * caso que motivo esto era un rechazo en ingles que no explicaba nada, y el
 * usuario no tenia forma de saber que le faltaba una sola cosa.
 *
 * Se usa el mismo texto arriba (en el coach) y abajo (en el hint del portal).
 */
export function mensajeFaltante(ids: string[]): string {
  const textos = textosDe(ids);
  if (textos.length === 0) return "";
  return `${textos.length === 1 ? "Falta" : "Faltan"}: ${textos.join(", ")}`;
}

/** Datos que se interpolan dentro del script del bridge. */
export const REGLAS_PARA_BRIDGE = {
  reglas: REGLAS_CONTRASENA,
  ejemplo: EJEMPLO_CONTRASENA,
  aviso: AVISO_CONTRASENA,
  resumen: RESUMEN_REGLAS,
};

export interface ExplicacionPortal {
  titulo: string;
  detalle: string;
  pasos: string[];
  ejemplo?: string;
}

/** Saca el texto que el portal escondio entre parentesis: "(Detalle: ...)" */
function soloDetalle(texto: string): string {
  const m = texto.match(/\(\s*detalle\s*:?\s*([^)]*)\)?/i);
  return m ? m[1].trim() : "";
}

interface ReglaTraduccion {
  probar: RegExp;
  armar: () => ExplicacionPortal;
}

// El orden importa: primero la causa mas especifica (contrasena debil) y al
// final la mas generica (conexion). Si dos patrones pican el mismo texto, gana
// el de arriba.
const REGLAS_TRADUCCION: ReglaTraduccion[] = [
  {
    probar: /(weak|easy to guess|too\s+(weak|simple|common)|pobre|common\s+password)/i,
    armar: () => ({
      titulo: "Tu contraseña es demasiado fácil de adivinar",
      detalle:
        "El portal la rechazó por seguridad, no por un problema del formulario. Cámbiala por una que cumpla esto:",
      pasos: REGLAS_CONTRASENA.map((r) => r.texto),
      ejemplo: EJEMPLO_CONTRASENA,
    }),
  },
  {
    probar: /(at least\s+\d+\s+characters|debe\s+tener\s+al\s+menos|too\s+short|m[ií]nimo\s+\d+\s+caracteres)/i,
    armar: () => ({
      titulo: "La contraseña es muy corta",
      detalle: `El portal pide al menos ${LONGITUD_MINIMA} caracteres, y además que no sea fácil de adivinar:`,
      pasos: REGLAS_CONTRASENA.map((r) => r.texto),
      ejemplo: EJEMPLO_CONTRASENA,
    }),
  },
  {
    probar: /(user\s+already\s+(registered|exists)|already\s+been\s+registered|email\s+address\s+.*already)/i,
    armar: () => ({
      titulo: "Ese correo ya tiene una cuenta",
      detalle:
        "Si la cuenta es tuya, inicia sesión. Si no es tuya o no recuerdas la contraseña, escríbenos por WhatsApp con tu cédula y la revisamos.",
      pasos: [],
    }),
  },
  {
    probar: /(email\s+not\s+authorized|email\s+address\s+invalid|invalid\s+email|email\s+address\s+.*is\s+invalid|email\s+address\s+.*not\s+allowed)/i,
    armar: () => ({
      titulo: "El correo no es válido",
      detalle:
        "Revisa que esté bien escrito y que no sea un correo de prueba: algunos dominios de correo temporal no se aceptan.",
      pasos: [],
    }),
  },
  {
    probar: /(email\s+not\s+confirmed|not\s+confirmed)/i,
    armar: () => ({
      titulo: "Falta confirmar el correo",
      detalle:
        "Abre el correo de confirmación que te enviamos (mira también spam) y vuelve a entrar a la página.",
      pasos: [],
    }),
  },
  {
    probar: /(rate\s+limit|too\s+many\s+requests|demasiados\s+intentos|slow\s+down|security\s+update\s+required)/i,
    armar: () => ({
      titulo: "Demasiados intentos seguidos",
      detalle: "Espera unos minutos y vuelve a intentarlo una sola vez. Tus datos están bien.",
      pasos: [],
    }),
  },
  {
    probar: /invalid\s+login\s+credentials/i,
    armar: () => ({
      titulo: "El correo o la contraseña no coinciden",
      detalle: "Si es tu cuenta, intenta iniciar sesión de nuevo o recupera la contraseña.",
      pasos: [],
    }),
  },
  {
    probar: /(token\s+has\s+expired|token\s+is\s+expired|invalid\s+token|jwt)/i,
    armar: () => ({
      titulo: "La página se quedó vieja",
      detalle: "Recarga la página y repite el paso. No hay que volver a llenar los datos.",
      pasos: [],
    }),
  },
  {
    probar: /(failed\s+to\s+fetch|network|load\s+failed|conexi[oó]n|se\s+cay[oó])/i,
    armar: () => ({
      titulo: "Se perdió la conexión con el portal",
      detalle:
        "Cambia entre datos y WiFi, o espera un momento. Tus datos ya están guardados de nuestro lado: no hay que volver a empezar.",
      pasos: [],
    }),
  },
];

/**
 * Traduce un error del portal a algo que se pueda seguir.
 *
 * `texto` es el `#msg` completo, con el "Detalle:" del portal si lo hay. Se mira
 * primero el detalle (que es donde esta la causa real) y despues el texto
 * entero, por si el portal cambia el envoltorio.
 *
 * Devuelve `null` cuando no reconoce el error: en ese caso la interfaz sigue
 * mostrando el texto original, porque inventar una causa es peor que dejarla en
 * ingles.
 */
export function explicarErrorPortal(texto: string | null | undefined): ExplicacionPortal | null {
  const completo = String(texto || "").trim();
  if (!completo) return null;

  const detalle = soloDetalle(completo);
  for (const regla of REGLAS_TRADUCCION) {
    if (detalle && regla.probar.test(detalle)) return regla.armar();
  }
  for (const regla of REGLAS_TRADUCCION) {
    if (regla.probar.test(completo)) return regla.armar();
  }
  return null;
}
