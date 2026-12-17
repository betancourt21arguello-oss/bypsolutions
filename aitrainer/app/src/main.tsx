import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

// Captura temprana del prompt nativo de instalacion PWA.
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  (window as unknown as { __bypDeferredPrompt?: Event }).__bypDeferredPrompt = e;
});

// Registro de Service Worker con scope estricto /aitrainer/app/.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/aitrainer/app/sw.js", { scope: "/aitrainer/app/" })
      .catch(() => undefined);
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
