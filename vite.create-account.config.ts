import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone "crear cuenta de Minute" portal (create-account.html)
// into dist/create-account.html. `scripts/copy-create-account.js` then moves
// it to dist/aitrainer/create-account/index.html so it is served from the
// clean path /aitrainer/create-account/.
// emptyOutDir: false preserves the rest of dist/.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/create-account"),
    },
  },
  envDir: __dirname,
  server: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  base: "/aitrainer/create-account/",
  publicDir: false,
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "create-account.html"),
    },
  },
});
