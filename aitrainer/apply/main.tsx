import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import FormApp from "./App";
import "./apply.css";
import { APP_VERSION, BUILD_TIMESTAMP } from "./version";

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

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <FormApp />
    </StrictMode>
  );
}
