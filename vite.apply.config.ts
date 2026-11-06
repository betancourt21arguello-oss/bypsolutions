import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone virtual assistant application form (apply.html) into dist/apply.html.
// The deploy copy step then moves it to dist/aitrainer/apply/index.html (deleting the .html at
// the root) so the page is served from the clean /aitrainer/apply/ path. This mirrors the form
// build pattern while keeping the apply app completely independent from src/form/.
// emptyOutDir: false preserves the main build's dist/ contents.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/apply"),
    },
  },
  build: {
    emptyOutDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "apply.html"),
    },
  },
});
