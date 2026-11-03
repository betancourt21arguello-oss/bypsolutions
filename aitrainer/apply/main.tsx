import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import FormApp from "./App";
import AddPaymentMethod from "./AddPaymentMethod";
import "./apply.css";
import { APP_VERSION, BUILD_TIMESTAMP } from "./version";
import { installAutoUpdate } from "./autoUpdate";

// Fuerza que cualquier telefono con una version vieja se recargue a la ultima
// publicada en cuanto entra al formulario (ver autoUpdate.ts).
installAutoUpdate();

// ============================================
// VERSION INFO - Check console to verify deploy
// ============================================
console.log(
  `%c🚀 ByP Solutions - Apply Form%c\n` +
  `Version: ${APP_VERSION}\n` +
  `Build: ${BUILD_TIMESTAMP}`,
  "color: #7257c7; font-weight: bold; font-size: 14px;",
  "color: #667085; font-size: 11px;"
);

// ============================================================
// Rutas dentro del mismo bundle
// ------------------------------------------------------------
// `_redirects` ya manda `/aitrainer/apply/*` a este mismo index.html
// (ver public/_redirects), asi que el portal de metodo de pago no necesita
// ni un build aparte ni una entrada nueva en Vite: se sirve este bundle y se
// decide que pintar segun la URL.
//
//   /aitrainer/apply                       -> el formulario (wizard)
//   /aitrainer/apply/addpaymentmethod      -> el portal suelto de pago
//
// Se compara por el ULTIMO segmento en vez de por la ruta entera a proposito:
// asi funciona igual si el bundle se sirve en un subdirectorio de pruebas
// (por ejemplo http://localhost:5173/addpaymentmethod) sin tener que cambiar
// esta linea.
// ============================================================
const path = window.location.pathname.replace(/\/+$/, "");
const isAddPaymentMethod = path.endsWith("/addpaymentmethod");

if (isAddPaymentMethod) {
  console.log(
    `%c💳 Portal de método de pago%c\n` +
      `Ruta: ${window.location.pathname}`,
    "color: #16a36b; font-weight: bold; font-size: 14px;",
    "color: #667085; font-size: 11px;"
  );
}

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(
    <StrictMode>
      {isAddPaymentMethod ? <AddPaymentMethod /> : <FormApp />}
    </StrictMode>
  );
}

