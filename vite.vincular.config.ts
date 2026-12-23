import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone simplified onboarding portal (vincular.html) into
// dist/vincular.html. `scripts/copy-vincular.js` then moves it to
// dist/aitrainer/vincular/index.html (and the same file to
// dist/aitrainer/colaboradores/vincular/index.html) so it is served from
// those clean paths.
// emptyOutDir: false preserves the rest of dist/.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/vincular"),
    },
  },
  envDir: __dirname,
  server: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  base: "/aitrainer/vincular/",
  publicDir: false,
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "vincular.html"),
    },
  },
});
