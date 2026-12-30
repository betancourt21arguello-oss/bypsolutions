import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the "crear cuenta nueva" portal (correo, contraseña y código) into
// dist/create-account-new.html. `scripts/copy-create-account.js` then moves it
// to dist/aitrainer/create-account/new/index.html.
// emptyOutDir: false preserves the rest of dist/.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  envDir: __dirname,
  server: {
    host: "0.0.0.0",
    allowedHosts: true,
  },
  base: "/aitrainer/create-account/new/",
  publicDir: false,
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "create-account-new.html"),
    },
  },
});
