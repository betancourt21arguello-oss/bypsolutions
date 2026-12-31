"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import LabFlow from "@/components/lab-3d/lab-flow";
import QuizApp from "@/components/quiz-app";
import { Landing } from "@/components/inicia/landing";

const sinSuscripcion = () => () => {};
const servidor = () => false;
const esLegado = () => new URLSearchParams(window.location.search).get("v") === "1";

/**
 * Entrada de /aitrainer/inicia/.
 *   - Portada: la landing habitual (tarifas, FAQ, headmount). Sus CTAs
 *     "Iniciar postulación" abren el flujo interactivo 3D directamente en
 *     "Acceso · ¿Con qué celular vas a grabar?" (la pantalla inicial
 *     "Inicializar Unidad" está oculta).
 *   - El cuestionario anterior queda disponible como respaldo con ?v=1.
 * La decisión se toma en el cliente porque el sitio es una exportación estática.
 */
export default function EntrySwitch() {
  const legacy = useSyncExternalStore(sinSuscripcion, esLegado, servidor);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (started) window.scrollTo(0, 0);
  }, [started]);

  if (legacy) return <QuizApp />;
  return started ? (
    <LabFlow pantallaInicial="gate" onVolver={() => setStarted(false)} />
  ) : (
    <Landing onStart={() => setStarted(true)} />
  );
}
