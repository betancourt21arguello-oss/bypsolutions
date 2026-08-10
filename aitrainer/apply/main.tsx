import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import FormApp from "./App";
import "./apply.css";

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <FormApp />
    </StrictMode>
  );
}
