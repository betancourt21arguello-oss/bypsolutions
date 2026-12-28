import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// Captura temprana del prompt nativo de instalacion PWA.
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  (window as unknown as { __bypDeferredPrompt?: Event }).__bypDeferredPrompt = e;
});

// Registro de Service Worker con scope = BASE_URL: "/aitrainer/app/" en el
// sitio principal, "/" en el subdominio app.bypsolutionsbpo.com.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => undefined);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
