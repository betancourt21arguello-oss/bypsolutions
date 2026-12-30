import type { Metadata } from "next";
import LabFlow from "@/components/lab-3d/lab-flow";

// Laboratorio aislado: no indexar ni enlazar desde el flujo principal.
export const metadata: Metadata = {
  title: "Laboratorio 3D · Inicializar Unidad",
  robots: { index: false, follow: false },
};

export default function LabPage() {
  return <LabFlow />;
}
