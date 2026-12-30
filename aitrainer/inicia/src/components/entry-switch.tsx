"use client";

import { useEffect, useState } from "react";
import QuizApp from "@/components/quiz-app";
import RpgFlow from "@/components/rpg/rpg-flow";

/**
 * Entrada del sitio. La experiencia RPG (?v=2) es el flujo principal por defecto.
 * El flujo anterior queda solo como respaldo con ?v=1 (rollback temporal).
 * La decisión se toma en el cliente porque el sitio es una exportación estática
 * (sin searchParams en el servidor).
 */
export default function EntrySwitch() {
  const [legacy, setLegacy] = useState(false);
  useEffect(() => {
    setLegacy(new URLSearchParams(window.location.search).get("v") === "1");
  }, []);
  return legacy ? <QuizApp /> : <RpgFlow />;
}
