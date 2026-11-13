import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone "crear cuenta" portal (nueva-cuenta.html) into
// dist/nueva-cuenta.html. `scripts/copy-nueva-cuenta.js` then moves it to
// dist/aitrainer/nueva-cuenta/index.html so it is served from the clean path.
// emptyOutDir: false preserves the rest of dist/.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/nueva-cuenta"),
    },
  },
  envDir: __dirname,
  base: "/aitrainer/nueva-cuenta/",
  publicDir: false,
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "nueva-cuenta.html"),
    },
  },
});
