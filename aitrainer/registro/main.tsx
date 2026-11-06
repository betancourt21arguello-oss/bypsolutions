import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import RegistroApp from "./App";
import "./apply.css";
import { APP_VERSION, BUILD_TIMESTAMP } from "./version";

console.log(
  `%c🚀 ByP Solutions - Registro Tier 2%c\n` +
    `Version: ${APP_VERSION}\n` +
    `Build: ${BUILD_TIMESTAMP}`,
  "color: #7257c7; font-weight: bold; font-size: 14px;",
  "color: #667085; font-size: 11px;"
);

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <StrictMode>
      <RegistroApp />
    </StrictMode>
  );
}
