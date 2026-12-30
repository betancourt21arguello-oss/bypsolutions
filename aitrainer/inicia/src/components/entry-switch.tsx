"use client";

import { useEffect, useState } from "react";
import QuizApp from "@/components/quiz-app";
import RpgFlow from "@/components/rpg/rpg-flow";

/**
 * Entrada del sitio. El flujo actual sigue siendo el predeterminado.
 * Con ?v=2 se muestra la experiencia RPG. La decisión se toma en el cliente
 * porque el sitio es una exportación estática (sin searchParams en el servidor).
 */
export default function EntrySwitch() {
  const [v2, setV2] = useState(false);
  useEffect(() => {
    setV2(new URLSearchParams(window.location.search).get("v") === "2");
  }, []);
  return v2 ? <RpgFlow /> : <QuizApp />;
}
