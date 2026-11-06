import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone Tier 2 registration form (registro.html) into
// dist/registro.html. `scripts/copy-registro.js` then moves it to
// dist/aitrainer/registro/index.html so it is served from the clean path.
// emptyOutDir: false preserves the rest of dist/.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/registro"),
    },
  },
  // El .env vive en la raiz del repo, no en aitrainer/registro/.
  envDir: __dirname,
  // Rutas relativas del HTML (favicon) resueltas bajo la carpeta publicada.
  base: "/aitrainer/registro/",
  // No hornear el public/ global en este build de un solo archivo: el favicon
  // real lo copia scripts/copy-registro.js junto al index.html.
  publicDir: false,
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "registro.html"),
    },
  },
});
