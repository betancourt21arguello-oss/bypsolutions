"use client";

import { useSyncExternalStore } from "react";
import LabFlow from "@/components/lab-3d/lab-flow";
import QuizApp from "@/components/quiz-app";

const sinSuscripcion = () => () => {};
const servidor = () => false;
const esLegado = () => new URLSearchParams(window.location.search).get("v") === "1";

/**
 * Entrada de /aitrainer/inicia/. El flujo interactivo 3D (LabFlow) es el sistema
 * principal. El cuestionario anterior queda disponible solo como respaldo con
 * ?v=1 para comparación/rollback.
 * La decisión se toma en el cliente porque el sitio es una exportación estática.
 */
export default function EntrySwitch() {
  const legacy = useSyncExternalStore(sinSuscripcion, esLegado, servidor);
  return legacy ? <QuizApp /> : <LabFlow />;
}
