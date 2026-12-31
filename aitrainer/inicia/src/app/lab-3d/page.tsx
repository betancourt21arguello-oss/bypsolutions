import type { Metadata } from "next";
import LabFlow from "@/components/lab-3d/lab-flow";

// Alias de compatibilidad para enlaces existentes a /aitrainer/inicia/lab-3d/.
export const metadata: Metadata = {
  title: "Inicia · ByP Solutions — Iniciar postulación",
  description:
    "Verifica tu equipo y tu cédula, descubre tu ruta de trabajo y completa tu registro en Inicia.",
};

export default function LabPage() {
  return <LabFlow />;
}
