/**
 * Modelo de decisión del paso de identidad (cédula → correo → contacto).
 *
 * El paso se ramifica en TRES caminos, y la rama se elige con un solo dato:
 * lo que devuelve Supabase para esa cédula (`onboarding_datos_cedula`).
 *
 *   1. "nuevo"       la cédula no tiene registro en Supabase.
 *                    → saludo con el nombre del padrón (CNE) y se pide el correo.
 *   2. "reanudar"    la cédula tiene un registro en curso.
 *                    → saludo + el correo guardado, con botones de confirmar
 *                      (usar ese correo) o modificar (usar otro).
 *   3. "finalizado"  la cédula ya envió su solicitud.
 *                    → no se puede seguir: se avisa y se cierra.
 *
 * La rama NO depende de adivinar el correo: primero se pide la cédula, se
 * valida en el padrón y recién entonces se consulta Supabase. Así el error
 * "no encontramos un registro con esa cédula y correo" queda relegado a un
 * caso casi imposible (confirmar un correo guardado siempre encuentra el
 * registro) y el candidato nunca queda golpeado con un mensaje ambiguo.
 *
 * `destinoReanudacion` es el otro modelo de asignación: decide dónde retoma
 * el flujo un registro en curso, para pedir solo lo que falta.
 */

export type EstadoCedula = "en_progreso" | "finalizado" | null;

/** Los 3 caminos del paso de identidad. */
export type CaminoIdentidad = "nuevo" | "reanudar" | "finalizado";

/** Asignación de camino: estado de Supabase → camino del paso de identidad. */
export function caminoIdentidad(estado: EstadoCedula): CaminoIdentidad {
  if (estado === "finalizado") return "finalizado";
  if (estado === "en_progreso") return "reanudar";
  return "nuevo";
}

/** Registro guardado que se recupera con la cédula (servidor). */
export interface RegistroGuardado {
  estado: "en_progreso" | "finalizado" | null;
  email: string | null;
  nombre: string | null;
  paso: string | null;
}

/**
 * Destino de un registro en curso: dónde entra y con qué datos ya resueltos.
 *
 * Reglas (en orden):
 *  1. Si ya eligió el soporte del celular (`headmount_choice` guardado), lo
 *     único que falta es el cierre: entra directo a Identidad · contacto.
 *  2. Si el equipo quedó verificado en ESTA sesión y la mayoría de edad es
 *     derivable de la fecha guardada, solo falta residencia y fibra: entra al
 *     paso de la ciudad.
 *  3. Si el equipo quedó verificado pero no hay fecha, entra a confirmar la
 *     mayoría de edad.
 *  4. Si no se pudo verificar el equipo, entra al paso del equipo (con la
 *     opción restaurada y la detección previa, que ya muestra la pista).
 *
 * Lo que NO se puede restaurar (el perfil del laboratorio: horas, días, hogar,
 * actividad, experiencia) no se inventa: se vuelve a preguntar. Por eso el
 * destino nunca salta la calibración ni la encrucijada salvo que el headmount
 * ya esté decidido.
 */
export type DestinoReanudacion =
  | { paso: "gate"; gatePaso: "equipo" | "edad" | "residencia"; motivo: string }
  | { paso: "identidad"; identidadPaso: "contacto"; motivo: string };

export function destinoReanudacion(input: {
  headmountChoice: string | null;
  equipo: string | null;
  equipoVerificado: boolean;
  mayor18: boolean;
}): DestinoReanudacion {
  if (input.headmountChoice === "propio" || input.headmountChoice === "comprar" || input.headmountChoice === "comodato") {
    return {
      paso: "identidad",
      identidadPaso: "contacto",
      motivo: "Ya elegiste tu soporte para el celular: solo falta el cierre.",
    };
  }
  if (input.equipoVerificado && input.mayor18) {
    return {
      paso: "gate",
      gatePaso: "residencia",
      motivo: "Tu equipo y tu mayoría de edad ya están verificados: solo falta tu ciudad y tu conexión.",
    };
  }
  if (input.equipoVerificado) {
    return {
      paso: "gate",
      gatePaso: "edad",
      motivo: "Tu equipo ya está verificado: confirma tu mayoría de edad y sigue.",
    };
  }
  return {
    paso: "gate",
    gatePaso: "equipo",
    motivo: input.equipo
      ? "Vuelve a verificar tu equipo para continuar donde lo dejaste."
      : "Verifica tu equipo para continuar donde lo dejaste.",
  };
}
