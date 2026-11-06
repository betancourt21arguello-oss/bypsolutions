import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone candidate application form (form.html) into dist/form.html.
// The deploy copy step then moves it to dist/form/index.html (deleting the .html at
// the root) so the page is served from the clean /form/ path. This avoids Netlify's
// Pretty-URLs redirect (/form.html -> /form) looping with our rewrite rules.
// emptyOutDir: false preserves the main build's dist/ contents.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "form.html"),
    },
  },
});
