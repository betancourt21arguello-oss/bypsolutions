import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// El service worker se registra SOLO en index.html. Registrarlo aqui tambien
// hacia que la URL del script alternara entre dos valores en cada carga (con y
// sin ?v=): eso disparaba updatefound y el reload automatico congelaba la
// pagina en un bucle de recargas.

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
