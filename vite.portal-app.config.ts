import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  root: path.resolve(__dirname, "portal-app"),
  plugins: [react(), tailwindcss()],
  base: "/portal-app/",
  publicDir: false,
  build: {
    emptyOutDir: false,
    outDir: path.resolve(__dirname, "dist/portal-app"),
    rollupOptions: {
      input: path.resolve(__dirname, "portal-app/index.html"),
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "portal-app/src"),
    },
  },
});
