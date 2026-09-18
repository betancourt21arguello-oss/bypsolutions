import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Página pública de aceptación de Oferta Laboral (bypsolutionsbpo.com/ingreso).
// El agente llega desde un enlace con ?reclutador=<nombre>; sus datos base se
// leen de la Google Sheet de reclutamiento y el resto lo completa en el formulario.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);