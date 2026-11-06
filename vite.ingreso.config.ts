import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds the standalone "Oferta Laboral" agreement form (ingreso.html) into
// dist/ingreso/index.html, served publicly at https://bypsolutionsbpo.com/ingreso
// (the /ingreso rules live in public/_redirects and dist/_redirects).
//
// Mirrors vite.apply.config.ts / vite.form.config.ts: the bundle is inlined into
// a single HTML file and the intermediate ingreso.html is renamed to index.html
// in writeBundle so the page is served from the clean /ingreso/ path without a
// Cloudflare Pages pretty-URL redirect loop.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    {
      name: "fix-ingreso-html-output",
      writeBundle() {
        const dir = path.resolve(__dirname, "dist/ingreso");
        try {
          const src = path.resolve(dir, "ingreso.html");
          const dst = path.resolve(dir, "index.html");
          if (fs.existsSync(src)) {
            fs.rmSync(dst, { force: true });
            fs.renameSync(src, dst);
            console.log(
              "\n[fix-ingreso-html-output] dist/ingreso/ingreso.html -> dist/ingreso/index.html"
            );
          }
        } catch (e) {
          console.warn("\n[fix-ingreso-html-output] rename failed:", e);
        }
      },
    } as any,
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "aitrainer/ingreso/src"),
    },
  },
  build: {
    outDir: "dist/ingreso",
    emptyOutDir: true,
    // La página es single-file: no hace falta duplicar public/ (assets del sitio
    // principal) dentro de dist/ingreso. El favicon se emite igual porque
    // ingreso.html lo referencia como asset relativo.
    copyPublicDir: false,
    rollupOptions: {
      input: path.resolve(__dirname, "ingreso.html"),
    },
  },
});
