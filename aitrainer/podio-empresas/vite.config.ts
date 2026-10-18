import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  // Lee el .env de la raiz del repo (ahí viven VITE_SUPABASE_URL y
  // VITE_SUPABASE_ANON_KEY). Sin esto, vite busca .env dentro de
  // aitrainer/podio-empresas/ y no lo encuentra, dejando supabase en null.
  envDir: path.resolve(__dirname, "../../"),
});
